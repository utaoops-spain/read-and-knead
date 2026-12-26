// Runs before the app, in plain old JavaScript: browsers that can't start the app (Kindle and other e-readers) go to the light version.
(function () {
  var ua = navigator.userAgent, started = false;
  function light() { if (!started) { started = true; location.replace('/kindle/' + (location.search || '')); } }
  // Fire tablets (Silk) are ordinary Android tablets and run the full app
  if (/Kindle/i.test(ua) && !/Silk/i.test(ua)) return light();
  if (!('noModule' in document.createElement('script'))) return light();
  // the browser knows modules but not the syntax the app is written in
  window.addEventListener('error', function (e) { if (/SyntaxError/.test((e && e.message) || '')) light(); });
})();
