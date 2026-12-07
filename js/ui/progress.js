import {
  getProfile,
  getWeights,
  addWeight,
  deleteWeight,
  getSteps,
  todayISO,
} from '../core/store.js';
import {
  calcTargets,
  weightTrend,
  weeklyRate,
  projection,
  stepGoal,
} from '../core/engine.js';
import { icon } from './icons.js';
import { showToast, escapeHtml } from './toast.js';

function formatShortDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(y, m - 1, d));
}

function formatFullDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(y, m - 1, d));
}

function addDaysISO(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function isWeekendISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 || dow === 6;
}

function buildWeightChartSvg(trendData, goalKg) {
  const W = 340;
  const H = 190;
  const padL = 38;
  const padR = 12;
  const padT = 16;
  const padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = trendData.flatMap((p) => [p.kg, p.trend]);
  if (Number.isFinite(goalKg)) allVals.push(goalKg);

  let minV = Math.min(...allVals);
  let maxV = Math.max(...allVals);
  if (maxV - minV < 2) {
    minV -= 1.5;
    maxV += 1.5;
  } else {
    const margin = (maxV - minV) * 0.14;
    minV -= margin;
    maxV += margin;
  }

  const xAt = (i) =>
    trendData.length === 1
      ? padL + plotW / 2
      : padL + (i / (trendData.length - 1)) * plotW;

  const yAt = (v) => padT + ((maxV - v) / (maxV - minV)) * plotH;

  const gridVals = [minV, (minV + maxV) / 2, maxV];
  const gridLines = gridVals
    .map((val) => {
      const y = yAt(val).toFixed(1);
      return `
        <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--border-hairline)" stroke-width="1"/>
        <text x="${padL - 6}" y="${Number(y) + 4}" text-anchor="end" font-size="11" fill="var(--text-muted)" class="t-num">${val.toFixed(1)}</text>
      `;
    })
    .join('');

  const goalY = Number.isFinite(goalKg) ? yAt(goalKg) : null;
  const goalLine =
    goalY !== null && goalY >= padT - 4 && goalY <= H - padB + 4
      ? `
        <line x1="${padL}" y1="${goalY.toFixed(1)}" x2="${W - padR}" y2="${goalY.toFixed(1)}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.65"/>
        <text x="${W - padR}" y="${(goalY - 5).toFixed(1)}" text-anchor="end" font-size="11" fill="var(--accent-ink)">Цель ${goalKg}</text>
      `
      : '';

  const trendPath =
    trendData.length >= 2
      ? trendData
          .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(p.trend).toFixed(1)}`)
          .join(' ')
      : '';

  const points = trendData
    .map((p, i) => {
      const cx = xAt(i).toFixed(1);
      const cy = yAt(p.kg).toFixed(1);
      const isLast = i === trendData.length - 1;
      return `
        <g class="weight-point-hit" data-idx="${i}" tabindex="0" role="button" aria-label="${formatShortDate(p.date)}: ${p.kg} кг">
          <circle cx="${cx}" cy="${cy}" r="14" fill="transparent"/>
          <circle class="weight-point-focus" cx="${cx}" cy="${cy}" r="8" fill="none" stroke="var(--accent)" stroke-width="1.5"/>
          <circle class="weight-dot" cx="${cx}" cy="${cy}" r="${isLast ? '4.5' : '3.75'}" fill="${isLast ? 'var(--accent)' : 'var(--bg-surface)'}" stroke="${isLast ? 'var(--accent)' : 'var(--text-secondary)'}" stroke-width="1.75"/>
        </g>
      `;
    })
    .join('');

  const firstLabel = formatShortDate(trendData[0].date);
  const lastLabel = formatShortDate(trendData[trendData.length - 1].date);

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="График веса и линии тренда">
      ${gridLines}
      ${goalLine}
      ${
        trendPath
          ? `<path d="${trendPath}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`
          : ''
      }
      ${points}
      <text x="${padL}" y="${H - 6}" text-anchor="start" font-size="11" fill="var(--text-muted)">${escapeHtml(firstLabel)}</text>
      ${
        trendData.length > 1
          ? `<text x="${W - padR}" y="${H - 6}" text-anchor="end" font-size="11" fill="var(--text-muted)">${escapeHtml(lastLabel)}</text>`
          : ''
      }
    </svg>
  `;
}

function buildStepsChartSvg(stepsArr, sg, today) {
  const W = 340;
  const H = 142;
  const padL = 8;
  const padR = 8;
  const padT = 18;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const goal = sg.goal || 4500;
  const weekendMin = sg.weekendMin || 3000;

  const map = new Map(stepsArr.map((s) => [s.date, s.steps]));
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDaysISO(today, i - 13);
    const weekend = isWeekendISO(date);
    return { date, steps: map.get(date) || 0, weekend };
  });

  const maxSteps = Math.max(goal * 1.15, ...days.map((d) => d.steps), 1000);
  const barStep = plotW / days.length;
  const barW = Math.max(8, barStep - 6);
  const goalY = padT + (1 - goal / maxSteps) * plotH;
  const weekendY = padT + (1 - weekendMin / maxSteps) * plotH;

  const bars = days
    .map((d, i) => {
      const x = (padL + i * barStep + (barStep - barW) / 2).toFixed(1);
      const h = Math.max(3, (d.steps / maxSteps) * plotH);
      const y = (padT + plotH - h).toFixed(1);
      const targetForDay = d.weekend ? weekendMin : goal;
      const hitGoal = d.steps >= targetForDay;
      const fill = d.steps === 0 ? 'var(--bg-recessed)' : hitGoal ? 'var(--accent)' : 'var(--text-muted)';
      const opacity = d.steps === 0 ? '0.65' : hitGoal ? '0.96' : '0.42';
      return `<rect x="${x}" y="${y}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${fill}" opacity="${opacity}"><title>${formatShortDate(d.date)}: ${d.steps} шагов</title></rect>`;
    })
    .join('');

  return `
    <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Шаги за последние 14 дней с линией цели и минимумом выходных">
      <line x1="${padL}" y1="${goalY.toFixed(1)}" x2="${W - padR}" y2="${goalY.toFixed(1)}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.72"/>
      <text x="${W - padR}" y="${(goalY - 4).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--accent-ink)" class="t-num">Цель ${goal.toLocaleString('ru-RU')}</text>
      <line x1="${padL}" y1="${weekendY.toFixed(1)}" x2="${W - padR}" y2="${weekendY.toFixed(1)}" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="2 3" opacity="0.55"/>
      <text x="${padL}" y="${(weekendY - 4).toFixed(1)}" text-anchor="start" font-size="10" fill="var(--text-muted)" class="t-num">Вых. мин. ${weekendMin.toLocaleString('ru-RU')}</text>
      ${bars}
      <text x="${padL}" y="${H - 4}" font-size="11" fill="var(--text-muted)">${escapeHtml(formatShortDate(days[0].date))}</text>
      <text x="${W - padR}" y="${H - 4}" text-anchor="end" font-size="11" fill="var(--text-muted)">Сегодня</text>
    </svg>
  `;
}

export function renderProgress(container) {
  const profile = getProfile();
  if (!profile) return;

  const today = todayISO();
  const weights = getWeights();
  const stepsArr = getSteps();
  const trendData = weightTrend(weights);
  const latest = weights.length ? weights[weights.length - 1] : null;
  const currentWeight = latest ? latest.kg : profile.startWeightKg;

  const targets = calcTargets({ ...profile, currentWeightKg: currentWeight });
  const rate = weeklyRate(weights);
  const projDate = projection(weights, profile.goalWeightKg);
  const sg = stepGoal(profile, stepsArr, today);

  const delta = currentWeight - profile.startWeightKg;
  const deltaText =
    Math.abs(delta) < 0.05
      ? '0.0 кг'
      : `${delta > 0 ? '+' : '−'}${Math.abs(delta).toFixed(1)} кг`;

  const rateText =
    rate === null
      ? 'Мало данных'
      : `${rate > 0 ? '+' : rate < 0 ? '−' : ''}${Math.abs(rate).toFixed(2)} кг/нед`;

  const projText = projDate ? formatShortDate(projDate) : 'Пока рано';

  const latestTrend = trendData.length ? trendData[trendData.length - 1] : null;
  const defaultTooltip = latestTrend
    ? `${formatShortDate(latestTrend.date)} · ${latestTrend.kg} кг (тренд ${latestTrend.trend.toFixed(1)})`
    : 'Добавь первое взвешивание';

  container.innerHTML = `
    <div class="screen-view stack-5">
      <header class="page-header">
        <div class="page-header-inner">
          <div>
            <p class="page-date">Динамика без шума</p>
            <h1 class="t-large-title">Прогресс</h1>
          </div>
          <span class="t-caption t-num">Цель ${profile.goalWeightKg} кг</span>
        </div>
      </header>

      <section class="stats-grid" aria-label="Ключевые показатели">
        <div class="stat-card">
          <span class="t-caption">От старта</span>
          <span class="stat-value">${deltaText}</span>
          <span class="t-caption t-num">Сейчас ${currentWeight.toFixed(1)} кг</span>
        </div>
        <div class="stat-card">
          <span class="t-caption">ИМТ</span>
          <span class="stat-value">${targets.bmi.toFixed(1)}</span>
          <span class="t-caption">${escapeHtml(targets.bmiLabel)}</span>
        </div>
        <div class="stat-card">
          <span class="t-caption">Темп по тренду</span>
          <span class="stat-value" style="font-size:1.125rem">${rateText}</span>
          <span class="t-caption">За последние 14 дней</span>
        </div>
        <div class="stat-card">
          <span class="t-caption">Прогноз до цели</span>
          <span class="stat-value" style="font-size:1.125rem">${escapeHtml(projText)}</span>
          <span class="t-caption">При текущем тренде</span>
        </div>
      </section>

      <section class="card chart-card" aria-label="График веса">
        <div class="row-between">
          <h2 class="t-section">Вес и сглаженный тренд</h2>
          <span class="t-caption t-num">${weights.length} зап.</span>
        </div>
        <div class="chart-tooltip-bar" id="weight-chart-tooltip">${escapeHtml(defaultTooltip)}</div>
        ${
          trendData.length > 0
            ? buildWeightChartSvg(trendData, profile.goalWeightKg)
            : `<div class="card-recessed"><p class="t-subhead">Пока нет записей. Добавь первый вес ниже — здесь появится линия тренда.</p></div>`
        }
        <div class="chart-legend">
          <span><span class="dot" style="background:var(--accent)"></span> Линия тренда</span>
          <span><span class="dot" style="background:var(--text-secondary)"></span> Взвешивания</span>
        </div>
      </section>

      <section class="card chart-card" aria-label="График шагов">
        <div class="row-between">
          <h2 class="t-section">Шаги за 14 дней</h2>
          <span class="t-caption t-num">Цель ${sg.goal.toLocaleString('ru-RU')}</span>
        </div>
        ${buildStepsChartSvg(stepsArr, sg, today)}
        <div class="chart-legend">
          <span><span class="dot" style="background:var(--accent)"></span> Цель выполнена</span>
          <span><span class="dot" style="background:var(--text-muted);opacity:0.55"></span> Ниже цели</span>
        </div>
      </section>

      <section class="card stack-3" aria-label="Записать вес">
        <h2 class="t-section">Записать вес</h2>
        <form class="step-quick-form" id="progress-weigh-form" style="margin-top:0">
          <label class="sr-only" for="progress-weigh-input">Вес в килограммах</label>
          <div class="input-wrap" style="flex:1">
            <input
              id="progress-weigh-input"
              class="input input-recessed has-unit"
              type="text"
              inputmode="decimal"
              placeholder="${currentWeight.toFixed(1)}"
            >
            <span class="input-unit">кг</span>
          </div>
          <button type="submit" class="btn btn-primary btn-sm">Записать</button>
        </form>
      </section>

      <section class="stack-2" aria-label="История взвешиваний">
        <h2 class="section-label" style="margin:0">История взвешиваний</h2>
        ${
          weights.length > 0
            ? `
          <div class="list-group">
            ${[...weights]
              .reverse()
              .map(
                (w) => `
              <div class="list-row">
                <div class="stack-2" style="gap:2px">
                  <span class="t-body t-num" style="font-weight:500">${w.kg.toFixed(1)} кг</span>
                  <span class="t-caption">${escapeHtml(formatFullDate(w.date))}</span>
                </div>
                <button
                  type="button"
                  class="icon-btn"
                  data-delete-weight="${w.date}"
                  aria-label="Удалить запись за ${w.date}"
                >
                  ${icon('trash', { size: 18 })}
                </button>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : `<div class="card-recessed"><p class="t-subhead">Записей пока нет</p></div>`
        }
      </section>
    </div>
  `;

  const tooltipEl = container.querySelector('#weight-chart-tooltip');
  const pointHits = Array.from(container.querySelectorAll('.weight-point-hit'));
  pointHits.forEach((pt) => {
    const show = () => {
      const idx = Number(pt.dataset.idx);
      const item = trendData[idx];
      if (item && tooltipEl) {
        tooltipEl.textContent = `${formatShortDate(item.date)} · ${item.kg} кг (тренд ${item.trend.toFixed(1)})`;
      }
      pointHits.forEach((other) => {
        const dot = other.querySelector('.weight-dot');
        if (!dot) return;
        const active = other === pt;
        dot.setAttribute('r', active ? '4.5' : '3.75');
        dot.setAttribute('fill', active ? 'var(--accent)' : 'var(--bg-surface)');
        dot.setAttribute('stroke', active ? 'var(--accent)' : 'var(--text-secondary)');
      });
    };
    pt.addEventListener('click', show);
    pt.addEventListener('focus', show);
  });

  container.querySelector('#progress-weigh-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = container.querySelector('#progress-weigh-input');
    const val = Number(String(input.value).replace(',', '.').trim());
    if (!Number.isFinite(val) || val < 35 || val > 250) {
      showToast('Укажи вес от 35 до 250 кг', { type: 'error' });
      return;
    }
    addWeight(today, Number(val.toFixed(1)));
    showToast('Вес сохранён');
  });

  container.querySelectorAll('[data-delete-weight]').forEach((btn) => {
    btn.addEventListener('click', () => {
      deleteWeight(btn.dataset.deleteWeight);
      showToast('Запись удалена');
    });
  });
}
