(() => {
  const style = document.createElement('style');
  style.textContent = '.tk-menu-fields{display:none}.menu-item-depth-0 .tk-menu-fields,.menu-item-depth-1 .tk-menu-fields{display:block}.menu-item-depth-0 .tk-child,.menu-item-depth-1 .tk-parent{display:none}.tk-menu-fields img:not([src]){display:none}';
  document.head.append(style);
  document.addEventListener('focusin', ({target}) => {
    if (!target.matches('.tk-heading')) return;
    let parent = target.closest('li.menu-item');
    while (parent && !parent.matches('.menu-item-depth-0')) parent = parent.previousElementSibling;
    const names = new Set();
    for (let row = parent?.nextElementSibling; row && !row.matches('.menu-item-depth-0'); row = row.nextElementSibling) {
      const field = row.querySelector('.tk-heading');
      if (row.matches('.menu-item-depth-1') && field !== target && field?.value.trim()) names.add(field.value.trim());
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
