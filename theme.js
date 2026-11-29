// Follow the operating system until the visitor explicitly chooses a theme.
const themeButton = document.querySelector('#theme');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
try {
  const savedTheme = localStorage.getItem('physics-lab-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.dataset.theme = savedTheme;
  }
} catch {
  // The control still works when storage is unavailable.
}

function updateThemeButton() {
  const theme = document.documentElement.dataset.theme || (systemTheme.matches ? 'dark' : 'light');
  themeButton.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
}

themeButton.addEventListener('click', () => {
  const theme = themeButton.textContent === 'Light mode' ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem('physics-lab-theme', theme);
  } catch {
    // Keep the selection for the current page.
  }
  updateThemeButton();
});

systemTheme.addEventListener('change', updateThemeButton);
updateThemeButton();
