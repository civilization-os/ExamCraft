/**
 * ExamCraft 物理学习空间导航体系
 * 四大顶层空间：书桌（总览）/ 自习室（学习）/ 档案室（组卷与卷库）/ 考场（实战）
 */
export const ROOM_NAV_ITEMS = [
  {
    key: 'desk',
    label: '书桌',
    subtitle: '备考总览',
    icon: 'desk',
    defaultPath: 'dashboard',
    paths: ['dashboard'],
    subItems: []
  },
  {
    key: 'study',
    label: '自习室',
    subtitle: '学习巩固',
    icon: 'menu_book',
    defaultPath: 'courses',
    paths: ['courses', 'vocabulary', 'question-bank'],
    subItems: [
      { path: 'courses', label: '课程', icon: 'school', desc: '课程学习模块' },
      { path: 'vocabulary', label: '词汇卡盒', icon: 'style', desc: '艾宾浩斯词卡记忆' },
      { path: 'question-bank', label: '错题手账', icon: 'collections_bookmark', desc: '活页错题与遗忘重做' }
    ]
  },
  {
    key: 'archive',
    label: '档案室',
    subtitle: '组卷与卷库',
    icon: 'shelves',
    defaultPath: 'paper-library',
    paths: ['paper-library', 'exam-generator'],
    subItems: [
      { path: 'paper-library', label: '3D 试卷柜', icon: 'shelves', desc: '立体书架与牛皮纸档案袋' },
      { path: 'exam-generator', label: '制卷工坊', icon: 'auto_fix_high', desc: '文件/蓝图智能组卷' }
    ]
  },
  {
    key: 'exam',
    label: '考场',
    subtitle: '实战模考',
    icon: 'edit_document',
    defaultPath: 'exam-room',
    paths: ['exam-room', 'exam-result'],
    subItems: []
  }
];

export function getActiveRoomByPath(currentPath) {
  return ROOM_NAV_ITEMS.find((room) => room.paths.includes(currentPath)) || null;
}
