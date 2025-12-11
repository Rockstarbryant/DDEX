document.addEventListener("DOMContentLoaded", () => {
  const sidebar = document.querySelector('.w-96'); // initial class on sidebar
  const logContent = document.getElementById('logContent');
  const toggleBtn = document.getElementById('toggleLogBtn');

  if (!sidebar || !logContent || !toggleBtn) return;

  const icon = toggleBtn.querySelector('i');
  let isCollapsed = false;

  toggleBtn.addEventListener('click', () => {
    if (isCollapsed) {
      // Expand
      sidebar.classList.remove('w-12');
      sidebar.classList.add('w-96');
      logContent.classList.remove('hidden');
      icon.setAttribute('data-lucide', 'chevrons-left');  // Correct: double chevron left (collapse)
    } else {
      // Collapse
      sidebar.classList.remove('w-96');
      sidebar.classList.add('w-12');
      logContent.classList.add('hidden');
      icon.setAttribute('data-lucide', 'chevrons-right');  // Correct: double chevron right (expand)
    }

    isCollapsed = !isCollapsed;
    lucide.createIcons();  // Re-render the updated icon
  });
});