/* 知命 · 单页应用（Vue 3 全局构建，零构建）
   状态机: form -> loading -> result
   加载动效动机: 叙事（按真实排盘顺序揭示阶段）、反馈（进度条）、状态过渡（页面切换）
   仅动画 transform / opacity；所有计时器在阶段结束与卸载时严格清理。 */

const { createApp, ref, reactive, computed, onBeforeUnmount } = Vue;

const SHICHEN = [[23, '子时'], [1, '丑时'], [3, '寅时'], [5, '卯时'], [7, '辰时'], [9, '巳时'], [11, '午时'], [13, '未时'], [15, '申时'], [17, '酉时'], [19, '戌时'], [21, '亥时']];
const SHICHEN_RANGE = { 子时: '23:00-01:00', 丑时: '01:00-03:00', 寅时: '03:00-05:00', 卯时: '05:00-07:00', 辰时: '07:00-09:00', 巳时: '09:00-11:00', 午时: '11:00-13:00', 未时: '13:00-15:00', 申时: '15:00-17:00', 酉时: '17:00-19:00', 戌时: '19:00-21:00', 亥时: '21:00-23:00' };

function sig(s) {
  const t = String(s || '');
  if (/偏吉/.test(t)) return 'good';
  if (/偏凶/.test(t)) return 'bad';
  if (/参半|波动/.test(t)) return 'mixed';
  return 'neutral';
}

const app = createApp({
  setup() {
    const stage = ref('form');
    const form = reactive({ name: '', gender: '男', calendarType: 'solar', year: '', month: '', day: '', hour: '12', minute: '0', birthplace: '', currentCity: '' });
    const errors = reactive({});
    const formError = ref('');
    const loading = ref(false);
    const report = ref(null);
    const toast = reactive({ show: false, msg: '' });
    let toastTimer = null;
    let phaseTimer = null;

    const phases = ['校正真太阳时', '定四柱与十神', '排大运与流年', '写成白话解读'];
    const phase = ref(0);
    const progress = ref(0.08);
    const pillarLabels = ['年柱', '月柱', '日柱', '时柱'];
    const wxNames = ['木', '火', '土', '金', '水'];
    const quickPlaces = ['北京', '上海', '广东广州', '广东深圳', '浙江杭州', '四川成都', '重庆', '湖北武汉', '陕西西安', '江苏南京'];

    function pickPlace(p) {
      form.birthplace = p;
    }

    const shichenText = computed(() => {
      if (form.hour === '' || form.minute === '') return '按北京时间填写，会自动换算真太阳时';
      const h = Number(form.hour), m = Number(form.minute || 0);
      if (!Number.isFinite(h) || h < 0 || h > 23 || !Number.isFinite(m) || m < 0 || m > 59) return '时刻格式有误';
      const t = h + m / 60;
      let name = '子时';
      if (t >= 1) {
        for (const [start, label] of SHICHEN) {
          if (start === 23) continue;
          if (t >= start) name = label;
        }
      }
      return `对应${name}（${SHICHEN_RANGE[name]}）${h === 23 ? '，23 点后按次日计' : ''}`;
    });

    function showToast(msg) {
      toast.msg = msg; toast.show = true;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toast.show = false; }, 2400);
    }

    function stopPhaseTimer() {
      if (phaseTimer) { clearInterval(phaseTimer); phaseTimer = null; }
    }

    function validate() {
      const e = {};
      if (!String(form.name).trim()) e.name = '还缺一个称呼';
      const emptyDate = form.year === '' || form.month === '' || form.day === '';
      const y = Number(form.year), mo = Number(form.month), da = Number(form.day);
      if (emptyDate) e.date = '请把年、月、日填完整';
      else if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || da < 1 || da > 31) e.date = '日期超出可排范围（1900 至 2100 年）';
      const h = Number(form.hour), mi = Number(form.minute || 0);
      if (form.hour === '' || !Number.isFinite(h) || h < 0 || h > 23) e.time = '小时请填 0 到 23';
      else if (!Number.isFinite(mi) || mi < 0 || mi > 59) e.time = '分钟请填 0 到 59';
      if (!String(form.birthplace).trim()) e.birthplace = '请填写出生地，或直接填经度';
      Object.keys(errors).forEach((k) => delete errors[k]);
      Object.assign(errors, e);
      return Object.keys(e).length === 0;
    }

    async function submit() {
      if (loading.value) return;
      formError.value = '';
      if (!validate()) {
        formError.value = '还有几项没填对，按下面的提示改一下就好';
        return;
      }
      const payload = { ...form };
      payload.dateText = `${form.year}-${form.month}-${form.day} ${form.hour}:${form.minute || 0}`;

      loading.value = true;
      stage.value = 'loading';
      phase.value = 0;
      progress.value = 0.08;
      window.scrollTo(0, 0);

      // 阶段揭示动画：按真实排盘顺序推进，最小展示时长保证动效完整
      const minShow = new Promise((resolve) => setTimeout(resolve, 2600));
      phaseTimer = setInterval(() => {
        if (phase.value < phases.length - 1) {
          phase.value += 1;
          progress.value = 0.08 + (phase.value / phases.length) * 0.86;
        }
      }, 650);

      try {
        let data;
        if (globalThis.Zhiming && typeof globalThis.Zhiming.generateReport === 'function') {
          // GitHub Pages 静态版：没有后端，直接在浏览器里排盘
          data = globalThis.Zhiming.generateReport(payload);
        } else {
          const resp = await fetch('/api/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          data = await resp.json();
          if (!resp.ok) throw new Error(data.error || '解读没有生成成功，请再试一次');
        }
        await minShow;
        progress.value = 1;
        report.value = data;
        stage.value = 'result';
        window.scrollTo(0, 0);
      } catch (err) {
        formError.value = err.message || '解读没有生成成功，请再试一次';
        stage.value = 'form';
      } finally {
        stopPhaseTimer();
        loading.value = false;
      }
    }

    function back() {
      stage.value = 'form';
      report.value = null;
      window.scrollTo(0, 0);
    }

    function gan(i) { return (report.value?.chart.pillars || [])[i]?.gan || '-'; }
    function zhi(i) { return (report.value?.chart.pillars || [])[i]?.zhi || '-'; }
    function wxCount(w) { return (report.value?.chart.counts || {})[w] || 0; }
    function wxRatio(w) {
      const counts = report.value?.chart.counts || {};
      const max = Math.max(1, ...Object.values(counts));
      return (wxCount(w) / max).toFixed(3);
    }

    async function copyMarkdown() {
      if (!report.value) return;
      try {
        await navigator.clipboard.writeText(report.value.markdown || '');
        showToast('全文已复制');
      } catch {
        const ta = document.createElement('textarea');
        ta.value = report.value.markdown || '';
        ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(ok ? '全文已复制' : '复制没成功，可以改为下载 .md');
      }
    }

    onBeforeUnmount(() => { stopPhaseTimer(); clearTimeout(toastTimer); });

    return {
      stage, form, errors, formError, loading, report, toast,
      phases, phase, progress, pillarLabels, wxNames, quickPlaces, shichenText,
      submit, back, pickPlace, gan, zhi, wxCount, wxRatio, copyMarkdown, level: sig,
    };
  },
});

app.mount('#app');
