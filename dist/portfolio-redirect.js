const home = new URL('./', location.href);
home.search = location.search;
home.hash = location.hash;
location.replace(home.href);
