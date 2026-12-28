(function () {
  'use strict';
  var p = /[?&]agent=(code|terminal)\b/i.exec(location.search || '');
  if (!p) return;
  var mode = p[1].toLowerCase();
  function launch() {
    if (mode === 'code') {
      if (typeof setMode === 'function') setMode('code', true);
      var input = document.getElementById('prompt-input');
      if (input) input.placeholder = 'สั่งเอเจนต์ให้วางแผน หรือแก้โค้ด...';
      return;
    }
    var tries = 0;
    function openTerminal() {
      if (window.ninoConsole && typeof window.ninoConsole.open === 'function') {
        window.ninoConsole.open('terminal');
        var input = document.querySelector('#nino-console .nc-in input');
        if (input) input.value = 'agent ';
      } else if (++tries < 30) {
        setTimeout(openTerminal, 100);
      }
    }
    openTerminal();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(launch, 250); });
  else setTimeout(launch, 250);
})();
