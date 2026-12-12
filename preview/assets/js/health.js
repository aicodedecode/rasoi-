/* Health hub (/health/): the gym card's protein calculator.
   1.6–2.2 g protein per kg body weight a day while strength training, about 0.4 g/kg in each of four meals
   (ISSN 2017; Schoenfeld & Aragon 2018). Same maths as protein_target() / protein_per_meal() in includes/nutrition.php. */
(function () {
  'use strict';
  function ready(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  function proteinTarget(kg) { return [Math.round(kg * 1.6), Math.round(kg * 2.2), Math.round(kg * 0.4)]; }
  window.RasoiHealth = { proteinTarget: proteinTarget };
  ready(function () {
    var form = document.querySelector('[data-protein-calc]');
    if (!form) return;
    var out = form.querySelector('[data-protein-out]');
    function fill(tpl, v) { return tpl.replace('{1}', v[0]).replace('{2}', v[1]).replace('{3}', v[2]); }
    function show() {
      var kg = parseFloat(String(form.elements.kg.value).replace(',', '.'));
      if (!(kg >= 30 && kg <= 200)) { form.elements.kg.setAttribute('aria-invalid', 'true'); return; }
      form.elements.kg.removeAttribute('aria-invalid');
      var v = proteinTarget(kg);
      out.textContent = '';
      var en = document.createElement('span'); en.setAttribute('data-l', 'en'); en.textContent = fill(form.getAttribute('data-out-en'), v);
      var hi = document.createElement('span'); hi.setAttribute('data-l', 'hi'); hi.lang = 'hi'; hi.textContent = fill(form.getAttribute('data-out-hi'), v);
      out.appendChild(en); out.appendChild(hi);
    }
    form.addEventListener('submit', function (ev) { ev.preventDefault(); show(); });
    form.elements.kg.addEventListener('input', show);
    // v3.4: the profile's weight fills the calculator
    var P = window.Rasoi && window.Rasoi.Profile ? window.Rasoi.Profile.get() : null;
    if (P && P.weight && P.weight >= 30 && P.weight <= 200) { form.elements.kg.value = P.weight; show(); }
  });
})();
