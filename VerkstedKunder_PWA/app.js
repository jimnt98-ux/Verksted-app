// Simple data layer using localStorage
const store = {
  read() {
    try { return JSON.parse(localStorage.getItem('vk-data') || '{}'); }
    catch { return {}; }
  },
  write(data) {
    localStorage.setItem('vk-data', JSON.stringify(data));
  },
  init() {
    const d = this.read();
    if (!d.customers) d.customers = [];
    if (!d.cars) d.cars = [];
    if (!d.jobs) d.jobs = [];
    this.write(d);
  },
  id() { return Math.random().toString(36).slice(2, 10); }
};

store.init();

const q = sel => document.querySelector(sel);
const listEl = q('#customer-list');
const searchEl = q('#search');
const emptyHint = q('#empty-hint');

let state = { filter: '' };

function renderList() {
  const d = store.read();
  const term = state.filter.trim().toLowerCase();
  const rows = d.customers
    .map(c => ({
      ...c,
      cars: d.cars.filter(car => car.customerId === c.id)
    }))
    .filter(c => {
      if (!term) return true;
      const inName = c.name?.toLowerCase().includes(term);
      const inCars = c.cars.some(car =>
        car.reg?.toLowerCase().includes(term) ||
        car.make?.toLowerCase().includes(term) ||
        car.model?.toLowerCase().includes(term)
      );
      return inName || inCars;
    })
    .sort((a,b) => a.name.localeCompare(b.name));

  listEl.innerHTML = rows.map(c => {
    const plates = c.cars.map(car => car.reg).filter(Boolean).join(', ');
    return `<li><button data-id="${c.id}">
      <div style="display:flex; justify-content:space-between; gap:12px; align-items:center">
        <div>
          <div style="font-weight:600">${c.name || 'Uten navn'}</div>
          <div class="badge">${plates || ''}</div>
        </div>
        <div class="badge">${c.phone || ''}</div>
      </div>
    </button></li>`;
  }).join('');

  emptyHint.style.display = rows.length ? 'none' : 'block';
}

searchEl.addEventListener('input', () => {
  state.filter = searchEl.value;
  renderList();
});

// Navigation
const listScreen = q('#list-view');
const customerScreen = q('#customer-view');
const calendarScreen = q('#calendar-view');
const tabCustomers = q('#tab-customers');
const tabCalendar = q('#tab-calendar');

function show(screen) {
  for (const el of document.querySelectorAll('.screen')) el.classList.remove('active');
  screen.classList.add('active');
  for (const el of document.querySelectorAll('.tab')) el.classList.remove('active');
  if (screen === listScreen) tabCustomers.classList.add('active');
  if (screen === calendarScreen) tabCalendar.classList.add('active');
}

tabCustomers.addEventListener('click', () => show(listScreen));
tabCalendar.addEventListener('click', () => { renderCalendar(); show(calendarScreen); });

q('#add-btn').addEventListener('click', () => openCustomer());
listEl.addEventListener('click', e => {
  const btn = e.target.closest('button[data-id]');
  if (!btn) return;
  openCustomer(btn.dataset.id);
});

q('.back').addEventListener('click', () => show(listScreen));

// Customer view
const cvTitle = q('#cv-title');
const customerForm = q('#customer-form');
const carsContainer = q('#cars-container');
const deleteBtn = q('#delete-customer');
const jobsList = q('#jobs-list');
const addJobBtn = q('#add-job');

let currentCustomerId = null;

function openCustomer(id=null) {
  const d = store.read();
  let c = { id: store.id(), name: '', phone: '', email: '', notes: '' };
  let cars = [];
  let jobs = [];
  if (id) {
    c = d.customers.find(x => x.id === id) || c;
    cars = d.cars.filter(car => car.customerId === c.id);
    jobs = d.jobs.filter(j => d.cars.find(car => car.id === j.carId && car.customerId === c.id));
  }
  currentCustomerId = c.id;
  cvTitle.textContent = id ? 'Kunde' : 'Ny kunde';
  customerForm.name.value = c.name || '';
  customerForm.phone.value = c.phone || '';
  customerForm.email.value = c.email || '';
  customerForm.notes.value = c.notes || '';

  renderCars(cars);
  renderJobs(jobs, d);

  deleteBtn.style.display = id ? 'inline-block' : 'none';
  show(customerScreen);
}

function renderCars(cars) {
  carsContainer.innerHTML = '';
  if (cars.length === 0) {
    carsContainer.insertAdjacentHTML('beforeend', '<div class="hint">Ingen biler registrert.</div>');
  }
  for (const car of cars) {
    const wrap = document.createElement('div');
    wrap.className = 'card';
    wrap.innerHTML = `
      <label>Skiltnummer<input value="${car.reg || ''}" data-field="reg" data-id="${car.id}"></label>
      <label>Merke<input value="${car.make || ''}" data-field="make" data-id="${car.id}"></label>
      <label>Modell<input value="${car.model || ''}" data-field="model" data-id="${car.id}"></label>
      <label>Årsmodell<input value="${car.year || ''}" data-field="year" data-id="${car.id}" inputmode="numeric"></label>
      <div class="actions">
        <button data-action="ics" data-id="${car.id}" class="secondary">Eksporter neste avtale (.ics)</button>
        <button data-action="del" data-id="${car.id}" class="danger">Slett bil</button>
      </div>
    `;
    carsContainer.appendChild(wrap);
  }

  carsContainer.addEventListener('input', (e) => {
    const input = e.target;
    if (!input.dataset.field) return;
    const d = store.read();
    const car = d.cars.find(c => c.id === input.dataset.id);
    if (!car) return;
    car[input.dataset.field] = input.value;
    store.write(d);
    renderList();
  });

  carsContainer.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const d = store.read();
    const car = d.cars.find(c => c.id === btn.dataset.id);
    if (!car) return;
    if (btn.dataset.action === 'del') {
      if (!confirm('Slette bilen og tilhørende jobber?')) return;
      d.jobs = d.jobs.filter(j => j.carId !== car.id);
      d.cars = d.cars.filter(c => c.id !== car.id);
      store.write(d);
      openCustomer(currentCustomerId);
      renderList();
    }
    if (btn.dataset.action === 'ics') {
      const jobs = d.jobs.filter(j => j.carId === car.id && j.next);
      if (jobs.length === 0) {
        alert('Ingen neste avtale registrert for denne bilen.');
        return;
      }
      const next = jobs.sort((a,b)=> new Date(a.next) - new Date(b.next))[0];
      const cust = d.customers.find(x => x.id === currentCustomerId);
      downloadICS(next, cust, car);
    }
  });
}

q('#add-car').addEventListener('click', () => {
  const d = store.read();
  const car = { id: store.id(), customerId: currentCustomerId, reg: '', make: '', model: '', year: '' };
  d.cars.push(car);
  store.write(d);
  openCustomer(currentCustomerId);
});

customerForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const d = store.read();
  let c = d.customers.find(x => x.id === currentCustomerId);
  if (!c) {
    c = { id: currentCustomerId };
    d.customers.push(c);
  }
  c.name = customerForm.name.value.trim();
  c.phone = customerForm.phone.value.trim();
  c.email = customerForm.email.value.trim();
  c.notes = customerForm.notes.value.trim();
  store.write(d);
  renderList();
  alert('Lagret');
});

deleteBtn.addEventListener('click', () => {
  if (!confirm('Slette kunden, biler og jobber?')) return;
  const d = store.read();
  const cars = d.cars.filter(c => c.customerId === currentCustomerId).map(c => c.id);
  d.jobs = d.jobs.filter(j => !cars.includes(j.carId));
  d.cars = d.cars.filter(c => c.customerId !== currentCustomerId);
  d.customers = d.customers.filter(c => c.id !== currentCustomerId);
  store.write(d);
  renderList();
  show(listScreen);
});

// Jobs
const jobDialog = q('#job-dialog');
const jobForm = q('#job-form');
addJobBtn.addEventListener('click', () => {
  jobForm.reset();
  jobDialog.showModal();
});

jobForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const d = store.read();
  const cars = d.cars.filter(c => c.customerId === currentCustomerId);
  if (cars.length === 0) {
    alert('Legg til en bil først.');
    return;
  }
  // For nå: knytt jobben til første bil (kan velges senere)
  const carId = cars[0].id;
  const job = {
    id: store.id(),
    carId,
    date: jobForm.date.value,
    description: jobForm.description.value.trim(),
    next: jobForm.next.value || null
  };
  d.jobs.push(job);
  store.write(d);
  jobDialog.close();
  openCustomer(currentCustomerId);
  renderCalendar();
});

function renderJobs(jobs, d) {
  if (jobs.length === 0) {
    jobsList.innerHTML = '<li class="hint">Ingen jobber registrert ennå.</li>';
    return;
  }
  jobsList.innerHTML = jobs
    .sort((a,b)=> new Date(b.date) - new Date(a.date))
    .map(j => {
      const car = d.cars.find(c => c.id === j.carId);
      const carLabel = car ? [car.reg, car.make, car.model].filter(Boolean).join(' ') : '';
      const next = j.next ? new Date(j.next).toLocaleString() : '—';
      return `<li style="padding:12px 16px;border-bottom:1px solid #1f1f22">
        <div class="badge">${carLabel}</div>
        <div style="white-space:pre-wrap;margin:6px 0">${escapeHtml(j.description)}</div>
        <div class="badge">Utført: ${new Date(j.date).toLocaleString()}</div>
        <div class="badge">Neste avtale: ${next}</div>
        <div class="actions">
          <button data-jid="${j.id}" class="secondary edit-job">Rediger</button>
          <button data-jid="${j.id}" class="danger del-job">Slett</button>
        </div>
      </li>`;
    }).join('');

  jobsList.addEventListener('click', e => {
    const del = e.target.closest('.del-job');
    const edit = e.target.closest('.edit-job');
    if (!del && !edit) return;
    const dta = store.read();
    const id = (del||edit).dataset.jid;
    if (del) {
      dta.jobs = dta.jobs.filter(j => j.id !== id);
      store.write(dta);
      openCustomer(currentCustomerId);
      renderCalendar();
    }
    if (edit) {
      const j = dta.jobs.find(x => x.id === id);
      if (!j) return;
      jobForm.date.value = j.date?.slice(0,16) || '';
      jobForm.description.value = j.description || '';
      jobForm.next.value = j.next ? j.next.slice(0,16) : '';
      jobDialog.showModal();
      // Overwrite on save
      jobForm.onsubmit = evt => {
        evt.preventDefault();
        j.date = jobForm.date.value;
        j.description = jobForm.description.value.trim();
        j.next = jobForm.next.value || null;
        store.write(dta);
        jobDialog.close();
        openCustomer(currentCustomerId);
        renderCalendar();
        // restore handler
        jobForm.onsubmit = defaultJobSubmit;
      };
    }
  });
}

function defaultJobSubmit(e) { /* placeholder, replaced when editing */ }
jobForm.onsubmit = defaultJobSubmit;

// Calendar view
function renderCalendar() {
  const d = store.read();
  const items = d.jobs
    .filter(j => j.next)
    .map(j => {
      const car = d.cars.find(c => c.id === j.carId);
      const cust = d.customers.find(x => x.id === car?.customerId);
      return {
        when: new Date(j.next),
        label: `${cust?.name || ''} – ${car?.reg || ''} ${car?.make || ''} ${car?.model || ''}`.trim(),
        job: j
      };
    })
    .sort((a,b) => a.when - b.when);
  const ul = document.querySelector('#calendar-list');
  if (items.length === 0) {
    ul.innerHTML = '<li class="hint">Ingen kommende avtaler.</li>';
    return;
  }
  ul.innerHTML = items.map(x => `
    <li>
      <div style="font-weight:600">${x.when.toLocaleString()}</div>
      <div class="badge">${escapeHtml(x.label)}</div>
      <div style="white-space:pre-wrap;margin:6px 0">${escapeHtml(x.job.description)}</div>
      <div class="actions">
        <button data-jid="${x.job.id}" class="secondary ics">Legg i kalender (.ics)</button>
      </div>
    </li>
  `).join('');

  ul.addEventListener('click', e => {
    const btn = e.target.closest('button.ics');
    if (!btn) return;
    const j = items.find(it => it.job.id === btn.dataset.jid).job;
    const car = d.cars.find(c => c.id === j.carId);
    const cust = d.customers.find(x => x.id === car?.customerId);
    downloadICS(j, cust, car);
  });
}

// ICS generator
function downloadICS(job, customer, car) {
  const dt = new Date(job.next);
  const dtEnd = new Date(dt.getTime() + 60*60*1000); // 1 time
  function fmt(x) {
    const pad = n => String(n).padStart(2,'0');
    return x.getUTCFullYear() + pad(x.getUTCMonth()+1) + pad(x.getUTCDate()) + 'T' +
           pad(x.getUTCHours()) + pad(x.getUTCMinutes()) + '00Z';
  }
  const summary = `Service: ${car?.reg || ''} ${car?.make || ''} ${car?.model || ''}`.trim();
  const desc = `${customer?.name || ''}\n${job.description || ''}`.trim();
  const body = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//VerkstedKunder//NO',
    'BEGIN:VEVENT',
    'UID:'+ (job.id || Math.random().toString(36).slice(2)),
    'DTSTAMP:'+ fmt(new Date()),
    'DTSTART:'+ fmt(dt),
    'DTEND:'+ fmt(dtEnd),
    'SUMMARY:'+ summary,
    'DESCRIPTION:'+ desc,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  const blob = new Blob([body], {type:'text/calendar'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'verksted-avtale.ics';
  a.click();
  URL.revokeObjectURL(a.href);
}

// Utilities
function escapeHtml(s) {
  return (s||'').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
}

// Tabs -> screens
document.addEventListener('DOMContentLoaded', () => {
  renderList();
  renderCalendar();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js');
  }
});
