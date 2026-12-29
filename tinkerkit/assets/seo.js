(() => {
	const form = document.querySelector('#tk-seo-edit');
	if (!form) return;
	let dirty = false;
	form.addEventListener('input', () => {
		dirty = true;
		form.querySelector('[role=status]').textContent = 'Unsaved changes';
	});
	form.addEventListener('submit', () => { dirty = false; });
	window.addEventListener('beforeunload', event => {
		if (!dirty) return;
		event.preventDefault();
		event.returnValue = '';
	});
	form.querySelectorAll('.tk-row').forEach(row => {
		const title = row.querySelector('input[type=text]');
		const description = row.querySelector('textarea');
		function preview() {
			row.querySelectorAll('.tk-preview b').forEach(el => el.textContent = title.value || title.placeholder);
			row.querySelector('.tk-preview span').textContent = description.value || 'Search engines may choose a snippet from this page.';
			row.querySelector('.tk-card span').textContent = description.value;
			const image = row.querySelector('.tk-media img');
			const card = row.querySelector('.tk-card img');
			card.hidden = image.hidden;
			if (!image.hidden && card.src !== image.src) card.src = image.src;
			for (const el of [title, description]) el.parentElement.querySelector('small').textContent = Array.from(el.value).length + ' characters';
		}
		row.addEventListener('input', preview);
		preview();
	});
	form.querySelectorAll('.tk-media').forEach(group => {
		const input = group.querySelector('input');
		const image = group.querySelector('img');
		const pick = group.querySelector('.tk-pick');
		const reset = group.querySelector('.tk-reset');
		let frame;
		function change(id, url) {
			input.value = id;
			if (url) image.src = url;
			else image.removeAttribute('src');
			image.hidden = !url;
			reset.hidden = !id;
			group.querySelector('small').hidden = !!id || !url;
			pick.textContent = id ? 'Replace' : 'Choose image';
			input.dispatchEvent(new Event('input', {bubbles:true}));
		}
		pick.onclick = () => {
			if (!frame) {
				frame = wp.media({title:'Social image', library:{type:'image'}, multiple:false});
				frame.on('select', () => {
					const item = frame.state().get('selection').first().toJSON();
					change(item.id, item.sizes?.medium?.url || item.url);
				});
			}
			frame.open();
		};
		reset.onclick = () => change(0, group.dataset.fallback);
	});
})();
