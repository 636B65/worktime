// Loaded before the page is drawn so a chosen theme doesn't flash. Without a choice, style.css follows the device.
function applyTheme() {
  let theme = null
  try { theme = localStorage.getItem('worktime-theme') } catch { /* Storage is blocked. */ }
  const root = document.documentElement
  if (theme === 'light' || theme === 'dark') root.dataset.theme = theme
  else delete root.dataset.theme
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    meta.content = (root.dataset.theme ?? meta.dataset.theme) === 'dark' ? '#182235' : '#ffffff'
  }
}
applyTheme()
// Another tab or the settings page changed the theme.
addEventListener('storage', applyTheme)
addEventListener('worktime-theme', applyTheme)
