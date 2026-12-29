// Exact origins only. A listing in the general app catalog is not an authorization.
export const clients = {
  events: {name:'同济活动日历', port:18790},
  tools: {name:'Hachile Tools', port:18791},
  team: {name:'同济组队广场', port:18792, icon:'UsersRound', color:'blue', saved:'#saved', unit:'组队收藏'},
  opp: {name:'同济机会站', port:18793, icon:'BriefcaseBusiness', color:'orange', saved:'?view=saved', unit:'机会收藏'},
  club: {name:'同济社团志', port:18794, icon:'Flag', color:'purple', saved:'?tab=saved', unit:'社团收藏'},
  lost: {name:'同济失物招领', port:18795, icon:'Search', color:'green', saved:'#saved', unit:'启事收藏'},
  room: {name:'同济空教室', port:18796, icon:'School', color:'cyan', saved:'?tab=saved', unit:'自习地点'},
  tjfood: {name:'同济饭团', port:18797, icon:'Utensils', color:'rose', saved:'?tab=favorites', unit:'菜品收藏'},
  relay: {name:'同济接力', port:18798, icon:'BookMarked', color:'green', saved:'#saved', unit:'文章收藏'},
  muscle: {name:'同济健身网', port:18803, icon:'Dumbbell', color:'green', saved:'#saved', unit:'健身收藏',
    scope:'同步你收藏的运动场馆、体育课程指南和健身技巧的编号。'},
  ai: {name:'AI 学习指南', port:18804, icon:'Bot', color:'blue', saved:'#saved', unit:'学习资料',
    scope:'同步收藏的学习资料编号。学习进度和搜索内容保存在本机。'},
  tjsim: {name:'同济大学模拟器', port:18799, icon:'Gamepad2', color:'purple', saved:'#cloud'},
  vote: {name:'Hachile Vote', group:'extra', port:18800, icon:'Vote', color:'purple', saved:'#mine', unit:'投票收藏',
    scope:'同步你主动收藏的投票链接。持有链接的人可以访问投票。选票、历史和管理凭据不会同步。'},
  ideas: {name:'Hachile Ideas', group:'extra', port:18801, icon:'Lightbulb', color:'orange', saved:'#saved', unit:'创意收藏',
    scope:'同步你收藏的创意。支持票、投稿和合作申请不会同步。'},
  bench: {name:'Hachile Bench', group:'extra', port:18802, icon:'ChartNoAxesColumn', color:'blue', saved:'#stars', unit:'模型收藏',
    scope:'同步你收藏的模型。自测答案和评测记录只保存在本机。'},
  forum: {name:'Hachile Forum', port:18805,
    scope:'用于核验发帖、回复和点赞时的身份。论坛独立保存讨论内容，撤销授权不会删除已发布的内容。'}
};

export function clientOrigins(local) {
  return Object.fromEntries(Object.entries(clients).map(([id, site]) =>
    [id, local ? 'http://localhost:' + site.port : 'https://' + id + '.hachile.org']));
}
