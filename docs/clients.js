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
  tjsim: {name:'同济大学模拟器', port:18799, icon:'Gamepad2', color:'purple', saved:'#cloud'}
};

export function clientOrigins(local) {
  return Object.fromEntries(Object.entries(clients).map(([id, site]) =>
    [id, local ? 'http://localhost:' + site.port : 'https://' + id + '.hachile.org']));
}
