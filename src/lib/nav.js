// Главное меню: одни и те же пункты в шапке и в бургер-меню
export const NAV_LINKS = [
  { to: '/catalog', label: 'Каталог', page: true },
  { to: '/catalog?type=plant', label: 'Растения', page: true },
  { to: '/catalog?type=planter', label: 'Кашпо', page: true },
  { to: '/catalog?type=care', label: 'Уход', page: true },
  { to: '#footer', label: 'Контакты' },
];

// Подсвечивает пункт, соответствующий текущему адресу
export function isActiveLink(link, pathname, search) {
  if (!link.page) return false;
  const [p, q = ''] = link.to.split('?');
  return pathname === p && search === (q ? `?${q}` : '');
}