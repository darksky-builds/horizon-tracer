/* red light mode before the first paint, so the screen never flashes white at night */
try { var r = localStorage.getItem('nreel:red'); if (r == null) r = localStorage.getItem('smp3:red'); if (JSON.parse(r)) document.documentElement.classList.add('red'); } catch (e) {}
