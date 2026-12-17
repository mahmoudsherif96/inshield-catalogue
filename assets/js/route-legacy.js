/* اللينكات القديمة بالـhash لازم توصل لنفس الصفحة.
   السيرفر ما بيشوفش اللي بعد #، فده مش تحويل HTTP: بيحصل في المتصفح قبل
   أول رسم، بـreplaceState عشان ميبقاش فيه خطوة زيادة في تاريخ الزائر.
   ملف خارجي مش سكربت جوّه الصفحة: سياسة المحتوى بتمنع الinline. */
(function () {
  var h = location.hash || '';
  if (h.indexOf('#/') !== 0) return;
  var raw = h.slice(1);
  var qi = raw.indexOf('?');
  var q = qi > -1 ? raw.slice(qi) : '';
  var parts = (qi > -1 ? raw.slice(0, qi) : raw).replace(/^\//, '').split('/').filter(Boolean);
  var k = parts[0] || '';
  var path = '/models';
  if (k === 'kit' && parts[1] && parts[2]) path = '/brands/' + parts[1] + '/' + parts[2];
  else if (k === 'brand' && parts[1]) path = '/brands/' + parts[1];
  else if (k === 'brands') path = '/brands';
  else if (k === 'models' && parts[1]) path = '/years/' + parts[1];
  else if (k === 'models') path = '/models';
  else if (k === 'year' && parts[1]) path = '/years/' + parts[1];
  else if (k === 'electric') path = '/electric';
  else if (k === 'material') path = '/material';
  else if (k === 'work') path = '/work';
  else if (k === 'search') path = '/search';
  else if (k === 'model' && parts[1] && parts[2]) path = '/brands/' + parts[1] + '/' + parts[2];
  else if (!k) path = '/';
  try { history.replaceState({}, '', path + q); } catch (e) {}
})();
