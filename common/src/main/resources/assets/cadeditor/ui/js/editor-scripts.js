/* Oriel runs connected classic script elements synchronously, using their
   resolved resource names for compilation, caching and dev-source reload. */
var EditorScripts = (function () {
  var loaded = Object.create(null);
  function load(file) {
    if (loaded[file]) return;
    var script = document.createElement('script');
    var src = 'js/' + file + '.js';
    if (typeof oriel === 'undefined' && typeof XMLHttpRequest === 'function') {
      // Browser preview executes the same classic script in its page scope.
      var request = new XMLHttpRequest();
      request.open('GET', src, false);
      request.send();
      if (request.status !== 200 && request.status !== 0) throw new Error('Editor script unavailable: ' + src);
      script.text = request.responseText;
    } else script.setAttribute('src', src);
    document.head.appendChild(script);
    loaded[file] = true;
  }
  return { load: load };
})();
