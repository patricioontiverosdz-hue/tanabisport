window.installAguinaldo = function ({ isAdmin, me, esc, today, displayName, sb, users, render }) {
    let bonuses = [], busy = false, identity;
    const fmt = value => Number(value).toLocaleString('es-MX',{style:'currency',currency:'MXN'});
    function bonusView(staff) {
      if (!isAdmin()) return '';
      return '<hr><h3>Aguinaldo 2026</h3><p>Captura el salario diario aplicable y los días computables hasta el cierre del año o la baja. El cálculo es bruto.</p>' +
        '<button class="btn small" data-bonus="list">Consultar aguinaldos</button><form data-bonus-form><div class="row">' +
        '<label>Persona <select name="employee" required>' + staff.map(u => '<option value="' + esc(u.id) + '">' + esc(u.name) + '</option>').join('') + '</select></label>' +
        '<label>Salario diario (MXN) <input name="daily" type="number" min=".01" step=".01" required></label>' +
        '<label>Días computables <input name="service" type="number" min="1" max="365" required></label>' +
        '<label>Días de aguinaldo anual <input name="benefit" type="number" min="15" step=".01" value="15" required></label>' +
        '<label>Fecha de reparto <input name="date" type="date" min="' + esc(today()) + '" max="2026-12-18" required></label></div>' +
        '<button class="btn small">Guardar cálculo</button></form><ul>' +
        bonuses.map(row => '<li><strong>' + esc(displayName(row.employee)) + '</strong> · ' + fmt(row.amount) +
          ' brutos · ' + esc(row.payout_date) + ' · ' + (row.paid_at ? 'Dispersado · ' + esc(row.payment_ref) :
          (row.approved_at ? 'Autorizado' : 'Pendiente') + ' <button class="btn small" data-person="' + esc(row.employee) +
          '" data-bonus="' + (row.approved_at ? 'paid">Registrar pago en Mercado Pago' : 'approve">Autorizar') + '</button>') + '</li>').join('') + '</ul>';
    }

    async function bonusUpdate(action, employee, fields = {}) {
      if (busy || !isAdmin()) return;
      const actor = me().id;
      const revision = bonuses.find(row => row.employee === employee)?.revision || null;
      busy = true;
      try {
        const rows = await sb('POST','/rest/v1/rpc/tsi_aguinaldo_2026',{p_action:action,p_employee:employee || null,p_revision:revision,...fields});
        if (me()?.id === actor && isAdmin()) { bonuses = rows; render(); }
      } catch (err) { if (me()?.id === actor) window.alert(err.message); }
      finally { busy = false; }
    }
    document.addEventListener('submit', event => {
      if (!event.target.matches('[data-bonus-form]') || !isAdmin()) return;
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.target));
      bonusUpdate('prepare',data.employee,{p_daily:Number(data.daily),p_service:Number(data.service),p_benefit:Number(data.benefit),p_date:data.date});
    });
    document.addEventListener('click', event => {
      const el = event.target.closest('[data-bonus]');
      if (!el || !isAdmin() || busy) return;
      const fields = {};
      if (el.dataset.bonus === 'paid') {
        fields.p_reference = window.prompt('Ingresa el folio de la transferencia realizada en Mercado Pago.')?.trim();
        if (!fields.p_reference) return;
      }
      bonusUpdate(el.dataset.bonus,el.dataset.person,fields);
    });

    return () => {
      if (identity !== me()?.id) { bonuses = []; identity = me()?.id; }
      return isAdmin() ? '<section class="card">' + bonusView(users().filter(u=>['admin','foto','editora'].includes(u.role))) + '</section>' : '';
    };
};
