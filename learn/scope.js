/* Built from Sky Planner's begin.js. Do not edit here. */
(function () {
  const SCOPES = {
    s50: { name: 'Seestar S50', fl: 250, w: 1920, h: 1080, px: 2.9, sensor: 'Sony IMX462', maker: '1.29° by 0.73°', hours: 'about 6', src: 'https://www.seestar.com/blogs/faq/s50' },
    s50pro: { name: 'Seestar S50 Pro', fl: 260, w: 3840, h: 2160, px: 2.9, bands: false, sensor: 'OS08B10', maker: '2.8° corner to corner', src: 'https://www.seestar.com/products/seestar-s50-pro-smart-telescope' },
    s30: { name: 'Seestar S30', fl: 150, w: 1920, h: 1080, px: 2.9, sensor: 'Sony IMX662', maker: '2.46° corner to corner', src: 'https://www.seestar.com/blogs/faq/s30' },
    s30plus: { name: 'Seestar S30 Plus', fl: 160, w: 2560, h: 1440, px: 2.9, bands: false, sensor: 'SC485SL', maker: '2.66° by 1.50°', src: 'https://www.seestar.com/blogs/seestar-guide/s30-plus-vs-s30-pro-a-budget-friendly-gateway-to-the-stars' },
    s30pro: { name: 'Seestar S30 Pro', fl: 160, w: 3840, h: 2160, px: 2.9, sensor: 'Sony IMX585', maker: '4.6° corner to corner', hours: '5 to 6', src: 'https://us.seestar.com/products/seestar-s30-pro' }
  };
  var k = 's30pro'; try { var v = JSON.parse(localStorage.getItem('smp3:scope')); if (SCOPES[v]) k = v; } catch (e) {}
  var s = SCOPES[k], Z = window.Core && window.Core.SEESTAR; s.key = k; window.SCOPE = s;
  if (Z) { Z.fl = s.fl; Z.w = s.w; Z.h = s.h; Z.px = s.px; Z.name = s.name; Z.fovW = 2 * Math.atan(s.w * s.px / 1000 / 2 / s.fl) * 180 / Math.PI; Z.fovH = 2 * Math.atan(s.h * s.px / 1000 / 2 / s.fl) * 180 / Math.PI; Z.scale = 206.265 * s.px / s.fl; }
})();
