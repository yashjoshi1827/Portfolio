const view = new URLSearchParams(location.search).get('view') || 'home';
if (/^[a-z0-9/-]+$/.test(view)) document.querySelector('#continue').href = '/#' + view;
