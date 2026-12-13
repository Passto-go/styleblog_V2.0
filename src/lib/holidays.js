// 法定节假日数据（写死在代码里，后台不配置）。
// 口径：
//   · 只收录国务院办公厅当年度通知里的「放假区间」，调休上班日一律不计（按站点需求）；
//   · 日期全部按北京时间（UTC+8）的日历日处理，跨时区访客看到的仍是同一份中国法定假日；
//   · 2026 已近年末，本文件只维护 2027 一整年。
//
// 数据来源：国务院办公厅《关于 2027 年部分节假日安排的通知》（中国政府网 / 新华社转载），
// 已与线上逐条核对，日期区间一致。

export const HOLIDAYS = {
  2027: [
    { name: '元旦', short: '元旦', start: '2027-01-01', end: '2027-01-03' },
    { name: '春节', short: '春节', start: '2027-02-05', end: '2027-02-13' },
    { name: '清明节', short: '清明', start: '2027-04-03', end: '2027-04-05' },
    { name: '劳动节', short: '劳动节', start: '2027-05-01', end: '2027-05-05' },
    { name: '端午节', short: '端午', start: '2027-06-09', end: '2027-06-09' },
    { name: '中秋节', short: '中秋', start: '2027-09-15', end: '2027-09-15' },
    { name: '国庆节', short: '国庆', start: '2027-10-01', end: '2027-10-07' },
  ],
};

const DAY_MS = 24 * 60 * 60 * 1000;

// 把 YYYY-MM-DD 解析成「北京时间当天零点」对应的 UTC 毫秒。
// 用 Date.UTC 而非 new Date(string)（后者按 UTC 解释日期字符串，在 TZ=UTC 的
// Worker 上恰好一致，但显式 UTC 更稳，不受运行环境 TZ 影响）。
function parseDay(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}

// 取北京时间（UTC+8）的今天，返回 'YYYY-MM-DD'。
// Worker 服务端 TZ 为 UTC，必须显式锁 Asia/Shanghai，否则凌晨会差一天。
export function beijingToday(now = Date.now()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(now));
  // en-CA 通常输出 YYYY-MM-DD；个别运行时会带分隔符差异，统一成横杠格式
  return String(parts).replace(/\//g, '-');
}

// 计算某假期总天数（含首尾）。
function totalDays(h) {
  return Math.round((parseDay(h.end) - parseDay(h.start)) / DAY_MS) + 1;
}

// 核心：按北京时间今天，返回下一个假日的完整状态。
//   status = 'upcoming'  —— 还没到，days = 距开始还有几天
//   status = 'today'     —— 假期第一天
//   status = 'ongoing'   —— 假期第 N 天（非首日）
// 当年已无后续假日时返回 null（调用方据此让该格自动收缩、不占位）。
export function nextHoliday(today = beijingToday()) {
  const list = Object.values(HOLIDAYS)
    .flat()
    .filter((h) => Number.isFinite(parseDay(h.start)) && Number.isFinite(parseDay(h.end)))
    .sort((a, b) => a.start.localeCompare(b.start));

  const t = parseDay(today);
  if (!Number.isFinite(t)) return null;

  for (const h of list) {
    const start = parseDay(h.start);
    const end = parseDay(h.end);
    const total = totalDays(h);

    if (t >= start && t <= end) {
      const index = Math.round((t - start) / DAY_MS) + 1;
      return {
        ...h,
        status: index === 1 ? 'today' : 'ongoing',
        index,
        total,
        days: 0,
      };
    }
    if (t < start) {
      return {
        ...h,
        status: 'upcoming',
        days: Math.round((start - t) / DAY_MS),
        index: 0,
        total,
      };
    }
  }
  return null;
}

// 判断某天是否处于假期中（供当前日期组件显示「第 N / 共 N 天」）。
export function holidayOn(today = beijingToday()) {
  const h = nextHoliday(today);
  return h && (h.status === 'today' || h.status === 'ongoing') ? h : null;
}
