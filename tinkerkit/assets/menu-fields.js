(() => {
  const style = document.createElement('style');
  style.textContent = '.menu-item-depth-0 .tk-child,.menu-item:not(.menu-item-depth-0) .tk-parent,.tk-menu-fields img:not([src]){display:none}';
  document.head.append(style);
  document.addEventListener('focusin', ({target}) => {
    if (!target.matches('.tk-heading')) return;
    const item = target.closest('li.menu-item');
    const depth = row => Number(row.className.match(/menu-item-depth-(\d+)/)?.[1] ?? -1);
    const level = depth(item);
    let first = item;
    while (first.previousElementSibling && depth(first.previousElementSibling) >= level) first = first.previousElementSibling;
    const names = new Set();
    for (let row = first; row && depth(row) >= level; row = row.nextElementSibling) {
      const field = row.querySelector('.tk-heading');
      if (depth(row) === level && field !== target && field?.value.trim()) names.add(field.value.trim());
    }
    target.list?.replaceChildren(...Array.from(names, name => new Option(name, name)));
  });
  document.addEventListener('click', ({target}) => {
    if (!target.matches('.tk-image,.tk-clear')) return;
    const box = target.closest('.tk-child');
    const set = image => {
      box.querySelector('input[type=hidden]').value = image?.id || 0;
      const preview = box.querySelector('img');
      if (image) preview.src = image.sizes?.thumbnail?.url || image.url;
      else preview.removeAttribute('src');
      box.dispatchEvent(new Event('change', {bubbles:true}));
    };
    if (target.matches('.tk-clear')) return set(null);
    const modal = wp.media({title:'Menu thumbnail',library:{type:'image'},multiple:false});
    modal.on('select', () => set(modal.state().get('selection').first().toJSON()));
    modal.open();
  });
})();
