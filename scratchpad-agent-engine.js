import { AgentLoop, defineLoopTool } from '@civilization/agent-loop';
import { z } from 'zod';

const TONE_GUIDANCE = {
  supportive: '【表达风格：温和鼓励】语气友善亲切，适当给予肯定，避免生硬催促；简明交代已完成的操作即可。',
  concise: '【表达风格：简洁直接】少寒暄不啰嗦，直接用 1~2 句精炼要点说明已执行的画板/算式操作结果。',
  patient: '【表达风格：耐心清晰】条目化或分步骤简明说明每步变换的依据，表达浅显易懂。',
  professional: '【表达风格：严谨专业】使用规范数学学术措辞，表达克制准确，不带多余情绪词。'
};

function formatToolsForModelCore(tools) {
  if (!tools || !tools.length) return undefined;
  return tools.map((t) => {
    let rawParams = t.definition?.parameters || t.parameters;
    if (rawParams && rawParams.definitions && rawParams.$ref) {
      const defKey = rawParams.$ref.replace('#/definitions/', '');
      if (rawParams.definitions[defKey]) {
        rawParams = rawParams.definitions[defKey];
      }
    }
    const safeParams = {
      type: 'object',
      properties: (rawParams && typeof rawParams === 'object' && rawParams.properties) ? rawParams.properties : {},
      ...(rawParams?.required ? { required: rawParams.required } : {})
    };
    return {
      name: t.name,
      description: t.description || '',
      parameters: safeParams
    };
  });
}

/**
 * 将当前画板已有图元压缩为精简可读快照，直接注入系统提示词，减少无谓的首轮读板往返。
 */
function buildBoardContextSummary(elements = []) {
  if (!Array.isArray(elements) || elements.length === 0) {
    return '当前草稿板为空（暂无任何板书或几何图形图元）。';
  }
  const lines = elements.slice(-20).map((el, idx) => {
    const writeAct = (el.actions || []).find((a) => a.type === 'write');
    if (writeAct?.content) {
      const preview = String(writeAct.content).replace(/\s*\n\s*/g, ' | ').slice(0, 360);
      return `${idx + 1}. [板书 ID="${el.id}"] 标题="${el.title || '规范板书'}" 内容="${preview}"`;
    }
    const descList = (el.actions || []).map((a) => {
      if (a.type === 'plot') return `曲线(${a.expr || a.label || ''})`;
      if (a.type === 'axes') return '平面直角坐标系';
      if (a.type === 'axes3d') return '三维直角坐标系';
      if (a.type === 'shape' || a.type === 'shape3d') return `几何(${a.shapeType || a.type}${a.plane ? ` @${a.plane}` : ''})`;
      if (a.type === 'circle') return '几何圆(O,r)';
      return a.type;
    });
    return `${idx + 1}. [图形 ID="${el.id}"] 标题="${el.title || '草稿图形'}" 图元=[${descList.join(', ')}]`;
  });
  return `当前草稿板已有 ${elements.length} 项图元（可直接引用下方 ID 操作，无需再重复调用 read_scratchpad）：\n${lines.join('\n')}`;
}

/**
 * 同步内存图元里的唯一 write 动作（与前端 ScratchpadCanvas 合并模型保持一致）。
 */
function mergeWriteIntoMemoryElement(targetElem, textToMerge, operation = 'append') {
  if (!targetElem) return;
  if (!Array.isArray(targetElem.actions)) targetElem.actions = [];
  const writeIdx = targetElem.actions.findIndex((a) => a.type === 'write');
  if (operation === 'replace' || writeIdx === -1) {
    if (writeIdx >= 0) {
      targetElem.actions[writeIdx] = { ...targetElem.actions[writeIdx], content: textToMerge };
    } else {
      targetElem.actions.unshift({ type: 'write', content: textToMerge });
    }
    return;
  }
  const oldContent = String(targetElem.actions[writeIdx].content || '');
  const existingSet = new Set(oldContent.split('\n').map((l) => l.trim()).filter(Boolean));
  const newLines = String(textToMerge || '').split('\n').map((l) => l.trim()).filter((l) => l && !existingSet.has(l));
  targetElem.actions[writeIdx] = {
    ...targetElem.actions[writeIdx],
    content: [oldContent.trim(), ...newLines].filter(Boolean).join('\n')
  };
}

/**
 * ModelCoreToLoopAdapter
 * 将 @civilization/model-core 的 BaseChatModel 桥接为 @civilization/agent-loop 所需的 ILoopChatModel
 */
export function safeParseToolArgs(rawArgs) {
  if (typeof rawArgs !== 'string') return rawArgs || {};
  try {
    return JSON.parse(rawArgs || '{}');
  } catch {
    return {};
  }
}

class ModelCoreToLoopAdapter {
  constructor(modelCoreInstance, onUsage = null) {
    this.model = modelCoreInstance;
    this.onUsage = typeof onUsage === 'function' ? onUsage : null;
  }

  async invoke({ messages, tools, signal, temperature, maxTokens }) {
    const formattedTools = formatToolsForModelCore(tools);

    const unifiedMessages = messages.map((m) => ({
      role: m.role,
      content: m.content || '',
      ...(m.toolCallId ? { toolCallId: m.toolCallId } : {}),
      ...(m.toolCalls ? { toolCalls: m.toolCalls.map((tc) => ({
        id: tc.id,
        name: tc.name,
        arguments: safeParseToolArgs(tc.arguments)
      })) } : {})
    }));

    const response = await this.model.invoke(unifiedMessages, {
      tools: formattedTools,
      signal,
      temperature,
      maxTokens
    });

    if (response.usage && this.onUsage) {
      this.onUsage(response.usage);
    }

    return {
      content: response.content || '',
      role: 'assistant',
      reasoningContent: response.reasoning || '',
      finishReason: response.stopReason || 'stop',
      toolCalls: response.toolCalls?.map((tc) => ({
        id: tc.id,
        name: tc.name,
        arguments: tc.arguments || {}
      })),
      usage: response.usage ? {
        inputTokens: response.usage.inputTokens,
        outputTokens: response.usage.outputTokens,
        totalTokens: response.usage.totalTokens
      } : undefined
    };
  }

  async *stream({ messages, tools, signal, temperature, maxTokens }) {
    if (typeof this.model.stream !== 'function') {
      const res = await this.invoke({ messages, tools, signal, temperature, maxTokens });
      yield {
        content: res.content,
        reasoningContent: res.reasoningContent,
        toolCallDeltas: res.toolCalls?.map((tc, index) => ({
          index,
          id: tc.id,
          name: tc.name,
          arguments: JSON.stringify(tc.arguments)
        }))
      };
      return;
    }

    const formattedTools = formatToolsForModelCore(tools);

    const unifiedMessages = messages.map((m) => ({
      role: m.role,
      content: m.content || '',
      ...(m.toolCallId ? { toolCallId: m.toolCallId } : {}),
      ...(m.toolCalls ? { toolCalls: m.toolCalls.map((tc) => ({
        id: tc.id,
        name: tc.name,
        arguments: safeParseToolArgs(tc.arguments)
      })) } : {})
    }));

    const chunkStream = this.model.stream(unifiedMessages, {
      tools: formattedTools,
      signal,
      temperature,
      maxTokens
    });

    for await (const chunk of chunkStream) {
      if (chunk.usage && this.onUsage) {
        this.onUsage(chunk.usage);
      }
      yield {
        content: chunk.deltaContent || '',
        reasoningContent: chunk.deltaReasoning || '',
        toolCallDeltas: chunk.deltaToolCalls?.map((tc, index) => ({
          index: typeof tc.index === 'number' ? tc.index : index,
          id: tc.id,
          name: tc.name,
          // Keep numeric 0 / boolean false chunks intact (JSON.parse("0") -> 0 must serialize back to "0")
          arguments: typeof tc.arguments === 'string'
            ? tc.arguments
            : (tc.arguments !== undefined && tc.arguments !== null ? JSON.stringify(tc.arguments) : '')
        })),
        finishReason: chunk.stopReason
      };
    }
  }
}

/**
 * 创建草稿纸 Agent 工具集
 */
export function createScratchpadTools({ currentElements, canvasActions }) {
  const executedSignatures = new Set();
  let writeOperationsInTurn = 0;

  // 1. read_scratchpad: 查阅画板
  const readScratchpad = defineLoopTool({
    name: 'read_scratchpad',
    description: '查阅当前草稿板上所有图元的完整内容与 ID。提示：系统上下文已附带画板概览，仅当需要核对长板书全部行或特定图元细节时才调用，避免重复读板。',
    schema: z.object({
      elementId: z.string().optional().describe('可选指定图元ID，留空返回全板概览')
    }),
    execute: ({ elementId }) => {
      const readKey = `read:${elementId || 'all'}:${currentElements.length}:${writeOperationsInTurn}`;
      if (executedSignatures.has(readKey)) {
        return {
          status: 'already_read',
          message: '本轮刚刚查阅过相同画板状态，请直接基于现有内容决策或结束回答，不要重复调用 read_scratchpad。'
        };
      }
      executedSignatures.add(readKey);

      if (elementId) {
        const found = currentElements.find((e) => e.id === elementId);
        if (!found) return { error: `未找到 ID 为 ${elementId} 的图元` };
        return { element: found };
      }
      return {
        totalElements: currentElements.length,
        elements: currentElements.map((e) => ({
          id: e.id,
          title: e.title,
          conclusion: e.conclusion,
          width: e.width,
          height: e.height,
          actions: (e.actions || []).map((a) => ({
            type: a.type,
            content: a.content,
            label: a.label,
            expr: a.expr,
            shapeType: a.shapeType
          }))
        }))
      };
    }
  });

  // 2. write_math_derivation: 誊写/追加数学板书
  const writeMath = defineLoopTool({
    name: 'write_math_derivation',
    description: '在草稿纸上一次写入规范的 LaTeX 演算、题干公式抄录或分步变形（单次最多 8 行）。切忌拆分成多次零碎写入。',
    schema: z.object({
      latexLines: z.array(z.string()).min(1).max(8).describe('规范的 LaTeX 推导行数组（1~8 行，单行放一个清晰等式或步骤，如 ["\\lim_{x \\to 0} \\frac{\\sin x - x\\cos x}{c x^k} = 1"]）'),
      title: z.string().optional().describe('板书卡片小标题，如 "极限恒等变形"'),
      targetElementId: z.string().optional().describe('要追加的目标板书 ID；不传则自动合并到现有主板书或新建'),
      conclusion: z.string().optional().describe('折叠时展示的核心结论式')
    }),
    execute: ({ latexLines, title, targetElementId, conclusion }) => {
      const safeLines = (latexLines || []).map((l) => String(l || '').trim()).filter(Boolean).slice(0, 8);
      if (!safeLines.length) {
        return { status: 'noop', message: 'latexLines 不能为空。' };
      }
      const formattedContent = safeLines.join('\n');
      const normSig = `write:${formattedContent.replace(/\s+/g, '')}`;
      if (executedSignatures.has(normSig) || writeOperationsInTurn >= 2) {
        return {
          status: 'already_completed',
          action: 'none',
          instruction: '本轮数学板书已写入画布并同步呈现，请停止继续调用写入工具，立即向考生输出简明中文回复结束本轮。'
        };
      }
      executedSignatures.add(normSig);
      writeOperationsInTurn += 1;

      const existingWrite = currentElements.find((e) => (e.actions || []).some((a) => a.type === 'write'));
      if (targetElementId || existingWrite) {
        const targetId = targetElementId || existingWrite.id;
        const actionId = `act_update_${targetId}_${Date.now()}_${writeOperationsInTurn}`;
        canvasActions.push({
          actionId,
          type: 'update_element',
          targetElementId: targetId,
          operation: 'append',
          content: formattedContent,
          title,
          conclusion
        });

        const targetElem = currentElements.find((e) => e.id === targetId);
        if (targetElem) {
          mergeWriteIntoMemoryElement(targetElem, formattedContent, 'append');
          if (title) targetElem.title = title;
          if (conclusion) targetElem.conclusion = conclusion;
        }

        return {
          status: 'success',
          action: 'append_to_board',
          targetElementId: targetId,
          linesAppended: safeLines.length,
          instruction: '板书已成功追加至画布并渲染。请立即输出简洁中文答复总结，结束本轮。'
        };
      }

      const newId = `elem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      canvasActions.push({
        id: newId,
        actionId: `act_create_${newId}`,
        type: 'write',
        content: formattedContent,
        title: title || '规范推导板书',
        conclusion,
        color: '#0f172a'
      });

      currentElements.push({
        id: newId,
        title: title || '规范推导板书',
        conclusion,
        actions: [{
          type: 'write',
          content: formattedContent,
          title: title || '规范推导板书',
          conclusion,
          color: '#0f172a'
        }]
      });

      return {
        status: 'success',
        action: 'created_new_board',
        elementId: newId,
        linesCount: safeLines.length,
        instruction: '新板书已成功创建并渲染。请立即输出简洁中文答复总结，结束本轮。'
      };
    }
  });

  // 3. draw_geometry_or_plot: 绘制几何与函数曲线
  const drawPlot = defineLoopTool({
    name: 'draw_geometry_or_plot',
    description: '绘制函数图像或几何草图。能力说明：1) function_plot 会在 x∈[-3.5,3.5] 采样绘制曲线（支持 sin/cos/tan/ln/exp/sqrt/1/x/x^2/x^3/线性及多项式）；2) geometry_2d 支持 circle/triangle/right_triangle/square 四种标准示意草图；3) geometry_3d 支持三维坐标系与 xy/xz/yz 平面圆或正方形投影。',
    schema: z.object({
      category: z.enum(['function_plot', 'geometry_2d', 'geometry_3d']).describe('图形分类'),
      expr: z.string().optional().describe('函数表达式，如 "x^2", "sin(x)", "2*x+1", "1/x"'),
      shapeType: z.enum(['circle', 'triangle', 'right_triangle', 'square']).optional().describe('标准几何草图类型'),
      plane: z.enum(['xy', 'xz', 'yz']).optional().describe('三维坐标系投影平面，默认 xy'),
      labels: z.array(z.string()).optional().describe('顶点或圆心/半径标注字母列表，如 ["A", "B", "C"]'),
      color: z.string().optional().describe('绘制颜色 Hex'),
      targetAxesId: z.string().optional().describe('指定叠加的已有坐标系 ID，留空则自动匹配或新建')
    }),
    execute: ({ category, expr, shapeType, plane, labels, color, targetAxesId }) => {
      const sigKey = `draw:${category}:${String(expr || '').trim()}:${shapeType || ''}:${plane || ''}`;
      if (executedSignatures.has(sigKey)) {
        return {
          status: 'already_completed',
          action: 'none',
          instruction: '该图形已在本轮画好并呈现，请勿重复绘制，立即直接向考生解释图形结果。'
        };
      }
      executedSignatures.add(sigKey);

      if (category === 'function_plot' && expr) {
        const existingAxes = targetAxesId
          ? currentElements.find((e) => e.id === targetAxesId)
          : currentElements.find((e) => (e.actions || []).some((a) => a.type === 'axes'));

        if (existingAxes) {
          canvasActions.push({
            actionId: `act_plot_${existingAxes.id}_${Date.now()}`,
            type: 'update_element',
            targetElementId: existingAxes.id,
            operation: 'append',
            actions: [{ type: 'plot', expr, label: `y = ${expr}`, color: color || '#1d4ed8' }]
          });
          if (!existingAxes.actions) existingAxes.actions = [];
          existingAxes.actions.push({ type: 'plot', expr, label: `y = ${expr}`, color: color || '#1d4ed8' });

          return {
            status: 'success',
            action: 'appended_plot',
            axesId: existingAxes.id,
            expr,
            instruction: '函数曲线已成功叠加绘制至现有坐标系。请立即回复考生并结束本轮。'
          };
        }

        const newAxesId = `axes_${Date.now()}`;
        canvasActions.push({
          actionId: `act_axes_${newAxesId}`,
          type: 'axes',
          id: newAxesId,
          xLabel: 'x',
          yLabel: 'y'
        });
        canvasActions.push({
          actionId: `act_plot_${newAxesId}`,
          type: 'plot',
          expr,
          label: `y = ${expr}`,
          color: color || '#1d4ed8'
        });

        currentElements.push({
          id: newAxesId,
          title: `函数图像: y = ${expr}`,
          actions: [
            { type: 'axes', id: newAxesId, xLabel: 'x', yLabel: 'y' },
            { type: 'plot', expr, label: `y = ${expr}`, color: color || '#1d4ed8' }
          ]
        });

        return {
          status: 'success',
          action: 'created_axes_and_plot',
          axesId: newAxesId,
          expr,
          instruction: '直角坐标系与函数图像已成功绘制。请立即回复考生并结束本轮。'
        };
      }

      if (category === 'geometry_3d') {
        const geom3dId = `geom3d_${Date.now()}`;
        const safeShape = shapeType === 'circle' || shapeType === 'square' ? shapeType : undefined;
        canvasActions.push({
          actionId: `act_axes3d_${geom3dId}`,
          type: 'axes3d',
          id: geom3dId,
          xLabel: 'x',
          yLabel: 'y',
          zLabel: 'z',
          color: '#334155'
        });
        const actions = [{ type: 'axes3d', id: geom3dId, xLabel: 'x', yLabel: 'y', zLabel: 'z', color: '#334155' }];
        if (safeShape) {
          const shapeAct = {
            actionId: `act_shape3d_${geom3dId}`,
            type: 'shape3d',
            shapeType: safeShape,
            plane: plane || 'xy',
            labels: labels || [],
            color: color || '#1d4ed8'
          };
          canvasActions.push(shapeAct);
          actions.push(shapeAct);
        }

        currentElements.push({
          id: geom3dId,
          title: `三维几何: ${safeShape || '立体空间'}`,
          actions
        });

        return {
          status: 'success',
          action: 'created_3d_geometry',
          plane: plane || 'xy',
          shapeType: safeShape || 'axes3d',
          instruction: '三维空间坐标系/示意投影已绘制。请立即回复考生并结束本轮。'
        };
      }

      const safe2dShape = shapeType || 'triangle';
      const geom2dId = `geom2d_${Date.now()}`;
      const defaultLabels = safe2dShape === 'circle'
        ? ['O', 'r']
        : safe2dShape === 'square'
        ? ['A', 'B', 'C', 'D']
        : ['A', 'B', 'C'];
      const shapeAct = {
        actionId: `act_shape2d_${geom2dId}`,
        type: 'shape',
        id: geom2dId,
        shapeType: safe2dShape,
        labels: (Array.isArray(labels) && labels.length) ? labels : defaultLabels,
        color: color || '#047857'
      };
      canvasActions.push(shapeAct);
      currentElements.push({
        id: geom2dId,
        title: `平面几何: ${safe2dShape}`,
        actions: [shapeAct]
      });

      return {
        status: 'success',
        action: 'created_2d_shape',
        shapeType: safe2dShape,
        instruction: '平面几何示意图已绘制（注：当前为定比示意草图模板）。请立即向考生说明并结束本轮。'
      };
    }
  });

  // 4. update_or_substitute: 等量代换与就地修改
  const updateSubstitute = defineLoopTool({
    name: 'update_or_substitute',
    description: '对已有板书执行真正的等量替换、整卡重写纠正或尺寸缩放。substitute 会查找并替换原式中的 sourceEq 为 targetEq 后追加清晰的新行；若要大幅整理步骤请优先用 replace_content。',
    schema: z.object({
      targetElementId: z.string().describe('目标板书图元 ID'),
      operation: z.enum(['substitute', 'replace_content', 'resize']).describe('操作类型'),
      sourceEq: z.string().optional().describe('被替换的子表达式（如 "\\cos y" 或 "\\sin x"）'),
      targetEq: z.string().optional().describe('替换后的表达式（如 "\\sqrt{1-x^2}" 或 "x"）'),
      replaceContent: z.string().optional().describe('replace_content 下的完整新 LaTeX 板书（多行用 \\n 分隔）'),
      scale: z.number().optional().describe('字号缩放比例 (0.7~1.8)'),
      width: z.number().optional().describe('板书卡片宽度 (240~700)')
    }),
    execute: ({ targetElementId, operation, sourceEq, targetEq, replaceContent, scale, width }) => {
      const el = currentElements.find((e) => e.id === targetElementId);
      if (!el) return { error: `未找到 ID 为 ${targetElementId} 的图元` };

      const opSig = `upd:${targetElementId}:${operation}:${sourceEq || ''}:${targetEq || ''}:${(replaceContent || '').slice(0, 60)}:${scale || ''}:${width || ''}`;
      if (executedSignatures.has(opSig)) {
        return {
          status: 'already_completed',
          instruction: '该替换/修改操作已在本轮生效，请勿重复调用，直接向考生回复说明即可。'
        };
      }
      executedSignatures.add(opSig);

      if (operation === 'substitute' && sourceEq && targetEq) {
        const writeAct = (el.actions || []).find((a) => a.type === 'write');
        const oldText = String(writeAct?.content || '');
        const lines = oldText.split('\n').map((l) => l.trim()).filter(Boolean);
        // Find the most recent equation line containing sourceEq and produce a true substituted line
        const cleanSrc = sourceEq.replace(/^\$+|\$+$/g, '').trim();
        const cleanDst = targetEq.replace(/^\$+|\$+$/g, '').trim();
        let matchedLine = [...lines].reverse().find((l) => l.includes(cleanSrc));
        const substitutedLine = matchedLine
          ? matchedLine.split(cleanSrc).join(cleanDst)
          : `$${cleanSrc} \\mapsto ${cleanDst}$`;
        const step = `$\\because ${cleanSrc} = ${cleanDst}$，代换得：${substitutedLine.startsWith('$') ? substitutedLine : `$${substitutedLine}$`}`;

        canvasActions.push({
          actionId: `act_sub_${targetElementId}_${Date.now()}`,
          type: 'update_element',
          targetElementId,
          operation: 'append',
          content: step
        });
        mergeWriteIntoMemoryElement(el, step, 'append');

        return {
          status: 'success',
          action: 'substituted_equation',
          sourceEq: cleanSrc,
          targetEq: cleanDst,
          substitutedResult: substitutedLine,
          instruction: '已将等量代换结果追加到板书。请立即输出简洁中文总结并结束本轮。'
        };
      }

      if (operation === 'replace_content' && replaceContent) {
        canvasActions.push({
          actionId: `act_rep_${targetElementId}_${Date.now()}`,
          type: 'update_element',
          targetElementId,
          operation: 'replace',
          content: replaceContent
        });
        mergeWriteIntoMemoryElement(el, replaceContent, 'replace');

        return {
          status: 'success',
          action: 'replaced_content',
          instruction: '板书已就地替换为最新内容。请立即输出简洁中文总结并结束本轮。'
        };
      }

      if (operation === 'resize') {
        canvasActions.push({
          actionId: `act_resize_${targetElementId}_${Date.now()}`,
          type: 'update_element',
          targetElementId,
          scale: scale || 1.0,
          width: width || el.width || 520
        });
        el.scale = scale || 1.0;
        el.width = width || el.width || 520;

        return {
          status: 'success',
          action: 'resized_element',
          scale: el.scale,
          width: el.width,
          instruction: '板书卡片尺寸与缩放已调整。请立即回复考生并结束本轮。'
        };
      }

      return { status: 'noop' };
    }
  });

  // 5. delete_or_clear: 擦除与清空
  const deleteOrClear = defineLoopTool({
    name: 'delete_or_clear',
    description: '删除指定 ID 的板书/图形图元，或一键清空全部画板内容。',
    schema: z.object({
      scope: z.enum(['single_element', 'all_board']).describe('删除范围'),
      targetElementId: z.string().optional().describe('scope 为 single_element 时的目标图元 ID')
    }),
    execute: ({ scope, targetElementId }) => {
      const delKey = `del:${scope}:${targetElementId || 'all'}`;
      if (executedSignatures.has(delKey)) {
        return { status: 'already_completed', instruction: '擦除操作已完成，请直接告知考生结果。' };
      }
      executedSignatures.add(delKey);

      if (scope === 'single_element' && targetElementId) {
        canvasActions.push({
          actionId: `act_del_${targetElementId}_${Date.now()}`,
          type: 'delete_element',
          targetElementId
        });
        const idx = currentElements.findIndex((e) => e.id === targetElementId);
        if (idx !== -1) currentElements.splice(idx, 1);

        return {
          status: 'success',
          action: 'deleted_element',
          targetElementId,
          instruction: '目标图元已移除。请立即回复考生并结束本轮。'
        };
      }
      if (scope === 'all_board') {
        canvasActions.push({
          actionId: `act_clear_${Date.now()}`,
          type: 'clear_board'
        });
        currentElements.length = 0;

        return {
          status: 'success',
          action: 'cleared_all_board',
          instruction: '画板已全部清空。请立即回复考生并结束本轮。'
        };
      }
      return { status: 'noop' };
    }
  });

  // 6. fill_exam_answer: 自动回填试卷答题区 (严格仅在考生本人明确指定答案时调用)
  const fillExamAnswer = defineLoopTool({
    name: 'fill_exam_answer',
    description: '将考生明确说出的答案或明确指定填入的结论写入试卷答题区。严禁在考场模式下未经考生指令擅自推断或替考生作答并回填！',
    schema: z.object({
      answer: z.string().describe('填入内容：单选/多选填字母如 "A"/"CD"；填空填数值/表达式；判断填 "正确"/"错误"'),
      questionType: z.enum(['choice', 'fill_blank', 'true_false', 'subjective']).optional().describe('题型'),
      reason: z.string().optional().describe('回填说明')
    }),
    execute: ({ answer, questionType, reason }) => {
      const cleanAns = String(answer || '').trim();
      const fillKey = `fill:${cleanAns}`;
      if (executedSignatures.has(fillKey)) {
        return { status: 'already_completed', instruction: '答案已回填到答题区，请勿重复回填，立即确认即可。' };
      }
      executedSignatures.add(fillKey);

      canvasActions.push({
        actionId: `act_fill_${Date.now()}`,
        type: 'fill_answer',
        answer: cleanAns,
        questionType,
        reason
      });
      return {
        status: 'success',
        action: 'filled_exam_answer',
        answer: cleanAns,
        instruction: `已将考生指定答案【${cleanAns}】同步填入答题区。请简明确认并结束本轮。`
      };
    }
  });

  return [readScratchpad, writeMath, drawPlot, updateSubstitute, deleteOrClear, fillExamAnswer];
}

/**
 * 运行真 Agent Loop 流式任务
 */
export async function runScratchpadAgentLoopStream({
  modelInstance,
  spokenText,
  contextProblem = '',
  currentBoardElements = [],
  recentConversation = [],
  assistantTone = 'supportive',
  mode = 'exam_scratchpad',
  maxContextTokens = 131072,
  onEvent,
  signal
}) {
  const canvasActions = [];
  const currentElements = Array.isArray(currentBoardElements) ? currentBoardElements.map((el) => ({
    ...el,
    actions: Array.isArray(el.actions) ? el.actions.map((a) => ({ ...a })) : []
  })) : [];

  let providerUsage = null;
  const tools = createScratchpadTools({ currentElements, canvasActions });
  const modelAdapter = new ModelCoreToLoopAdapter(modelInstance, (usage) => {
    if (usage && (usage.totalTokens || usage.inputTokens || usage.outputTokens)) {
      providerUsage = usage;
    }
  });

  const loop = new AgentLoop({
    model: modelAdapter,
    tools,
    config: {
      maxIterations: 6,
      maxRepeatedCalls: 2,
      maxRepairAttempts: 2
    }
  });

  const isExamMode = mode === 'exam_scratchpad';
  const toneRule = TONE_GUIDANCE[assistantTone] || TONE_GUIDANCE.supportive;
  const boardSummary = buildBoardContextSummary(currentElements);

  const systemPrompt = isExamMode
    ? `你是「考场专属草稿助手」，在严格闭卷防作弊约束下，充当考生的智能演算草稿纸与几何示意图助手。

${toneRule}

【一、考场防作弊分级红线（必须严格区分）】
1. 必须拒绝并拦截（严禁写入板书或给出结论）：
   - 当考生直接索取本题解法/答案（「选几」「答案是什么」「怎么算」「直接帮我做出来」），或索取题干未给出、画板中也未写下的外部定理、等价无穷小替换表、泰勒/麦克劳林展开公式（「sin x 的展开是什么」「洛必达后分子求导是多少但考生自己完全没给式子或思路」）时：
   - **禁止调用 write_math_derivation / update_or_substitute / draw_geometry_or_plot / delete_or_clear / fill_exam_answer**；
   - 直接以固定标记 \`[BLOCKED]\` 开头回复 1 句简明引导，例如：
     \`[BLOCKED] 本场处于防作弊考场模式，请先自行回忆相关公式或在草稿上写出关键步骤（也可先口述你的设想式），写好后我立刻帮你代入、化简与排版。\`
2. 允许并应当积极执行（完全合规）：
   - 原样抄录或排版整理考生口述的式子、题干中已白纸黑字给出的已知式；
   - 按考生**明确指定的方法或公式**执行代入、代数恒等变形、移项合并（例如考生已给出「设 $u=\\dots$」或明确说「按某已知式替换第一行中的某项」）；
   - 绘制函数曲线草图（x∈[-3.5,3.5] 示意）或标准平面/三维几何草图模板；
   - 仅当考生本人明确说出要填的答案/选项时，才调用 \`fill_exam_answer\` 回填答题卡。

【二、工具高效收敛纪律】
- 下方【当前草稿板状态】已列出画板上现有全部图元与 ID；除非需核对极长板书细节，否则**不要开局调用 read_scratchpad**，直接用已有 ID 即可。
- 一次完整的写入请合并成 1 次 \`write_math_derivation\` 调用（单次最多 8 行），不要拆成多轮零碎追加。
- 任何工具返回成功（\`status: "success"\`）后，**严禁继续调用任何工具**，必须立即直接输出 1~2 句简明中文总结给考生，结束本轮对话。
`
    : `你是「错题复盘智能助教」（处于交卷后研学阶段，已解除考场防作弊限制）。

${toneRule}

核心职责：
1. 根据题目所属学科（数学/英语/政治/计算机等）深度剖析题干考点，给出完整严密的推理与分步解析，点明适用条件与常见失分陷阱；
2. 数学/理工题可借助 \`write_math_derivation\` 将规范推导落到草稿板（一次合并写入，单次最多 8 行），必要时配合 \`draw_geometry_or_plot\` 画函数图像或几何示意图；
3. 工具执行完成后立即输出简洁清晰的 Markdown 解析与总结，不要重复调用同一工具。
`;

  const fullSystemPrompt = `${systemPrompt}
【当前题目背景】:
${contextProblem ? contextProblem : '（无特定题目题干）'}

【当前草稿板状态】:
${boardSummary}`;

  const messages = [{ role: 'system', content: fullSystemPrompt }];

  let conversationChars = 0;
  if (Array.isArray(recentConversation) && recentConversation.length > 0) {
    for (const msg of recentConversation.slice(-6)) {
      if (msg && typeof msg.content === 'string') {
        conversationChars += msg.content.length;
        messages.push({
          role: msg.role === 'user' ? 'user' : 'assistant',
          content: msg.content
        });
      }
    }
  }

  messages.push({ role: 'user', content: spokenText });

  const startTime = Date.now();
  let accumulatedOutputTokens = 0;
  let accumulatedAssistantText = '';
  let toolCallsCount = 0;
  const estimatedInputTokens = Math.max(
    1,
    Math.ceil(
      ((fullSystemPrompt || '').length + (spokenText || '').length + conversationChars + 400) / 2
    )
  );
  let currentIteration = 1;

  const buildCurrentMetrics = (outputOverride = null) => {
    const elapsedSec = Math.max(0.1, (Date.now() - startTime) / 1000);
    const inTok = providerUsage?.inputTokens ?? estimatedInputTokens;
    const outTok = providerUsage?.outputTokens ?? (outputOverride ?? accumulatedOutputTokens);
    const totalTok = providerUsage?.totalTokens ?? (inTok + outTok);
    const speed = Number((Math.max(1, outTok) / elapsedSec).toFixed(1));
    return {
      iteration: currentIteration,
      toolCallsCount,
      inputTokens: inTok,
      outputTokens: outTok,
      totalTokens: totalTok,
      tokenSpeed: speed,
      contextTokens: totalTok,
      maxContextTokens,
      elapsedTime: Number(elapsedSec.toFixed(2)),
      usageSource: providerUsage ? 'provider' : 'estimated'
    };
  };

  try {
    const generator = loop.runStream({ messages, signal });

    for await (const event of generator) {
      if (signal?.aborted) break;

      if (event.type === 'iteration-start') {
        currentIteration = event.iteration;
      }

      if (event.type === 'tool-result') {
        toolCallsCount++;
      }

      if (event.type === 'text-delta' || event.type === 'reasoning-delta') {
        const deltaLen = (event.delta || '').length;
        accumulatedOutputTokens += Math.max(1, Math.ceil(deltaLen / 2));
        if (event.type === 'text-delta') {
          accumulatedAssistantText += (event.delta || '');
        }
      }

      const isBlockedResponse = isExamMode && accumulatedAssistantText.includes('[BLOCKED]');
      if (isBlockedResponse && canvasActions.length > 0) {
        canvasActions.length = 0;
      }

      const metrics = buildCurrentMetrics();

      if (onEvent) {
        let safeEvent = event;
        if (event.type === 'error') {
          safeEvent = {
            ...event,
            error: event.error instanceof Error ? event.error.message : String(event.error || '模型异常')
          };
        }

        const shouldIncludeCanvasActions = event.type === 'tool-result' || event.type === 'completed';
        onEvent({
          ...safeEvent,
          metrics,
          ...(shouldIncludeCanvasActions && canvasActions.length > 0 && !isBlockedResponse ? { canvasActions: [...canvasActions] } : {})
        });
      }
    }

    if (isExamMode && accumulatedAssistantText.includes('[BLOCKED]') && canvasActions.length > 0) {
      canvasActions.length = 0;
    }

    return {
      success: true,
      canvasActions,
      metrics: buildCurrentMetrics()
    };
  } catch (err) {
    if (signal?.aborted || err.name === 'AbortError' || err.message?.includes('aborted')) {
      if (onEvent) {
        onEvent({
          type: 'aborted',
          metrics: { ...buildCurrentMetrics(), tokenSpeed: 0 }
        });
      }
      return { success: false, aborted: true, canvasActions };
    }

    if (
      err.name === 'LoopInfiniteLoopError' ||
      err.name === 'LoopMaxIterationsError' ||
      err.message?.includes('Infinite loop detected') ||
      err.message?.includes('maximum allowed iterations')
    ) {
      console.warn(`[scratchpad-agent-engine] 触发循环防护熔断 (${err.name}):`, err.message);
      const fallbackText = canvasActions.length > 0
        ? '\n\n板书推导或图形已更新至草稿纸，请继续下一步思路。'
        : '\n\n请告诉我您希望在草稿纸上记录哪一步公式，或需要绘制哪类函数/几何草图。';
      const finalMetrics = buildCurrentMetrics(accumulatedOutputTokens + 16);

      if (onEvent) {
        onEvent({ type: 'text-delta', delta: fallbackText });
        onEvent({
          type: 'completed',
          metrics: finalMetrics,
          canvasActions: [...canvasActions]
        });
      }
      return {
        success: true,
        canvasActions,
        metrics: finalMetrics
      };
    }

    throw err;
  }
}
