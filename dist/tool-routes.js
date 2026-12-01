export const toolsMenu = [
  ['today', 'dashboard', 'Daily dashboard'],
  ['grid', 'grid', 'Habit grid'],
  ['insights', 'insights', 'Insights'],
  ['motion', 'motion', 'Motion Lab'],
  ['notebook', 'notebook', 'Notebook guide'],
  ['settings', 'settings', 'Settings'],
];

const historical = new Map([
  ['habit-grid', 'grid'], ['motion-lab', 'motion'], ['quest-settings', 'settings'],
  ...toolsMenu.map(([page]) => [page, page]),
]);

export function toolPage(path) {
  if (path === 'tools') return 'today';
  if (path.startsWith('tools/')) {
    const page = path.slice(6);
    return toolsMenu.some(([name]) => name === page) ? page : null;
  }
  return historical.get(path) || null;
}
