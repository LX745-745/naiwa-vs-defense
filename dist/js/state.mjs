import { CAMPAIGN, LEVELS } from './core.mjs?v=0.9.16';

export const SAVE_KEY = 'naiwa-defense-save-v1';
const EXPORT_PREFIX = 'NAIWA1';
const bounded = (n, min, max, fallback) => typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
const checksum = text => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };

export function normalizeSave(input = {}) {
  const p = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const best = {}, wins = {};
  const ids = LEVELS.map(level => level.id);
  const cleared = ids.filter(id => Array.isArray(p.campaign?.cleared) && p.campaign.cleared.includes(id));
  const rawClaims = p.campaign?.rewardClaims && typeof p.campaign.rewardClaims === 'object' ? p.campaign.rewardClaims : {};
  const rewardClaims = {};
  for (const id of ids) {
    const rewards = CAMPAIGN[id].rewards;
    if (!rewards.length) continue;
    const listed = Array.isArray(rawClaims[id]) ? rawClaims[id] : [];
    const legacyClaim = id <= 4 && Array.isArray(p.campaign?.claimed) && p.campaign.claimed.includes(id);
    const claims = cleared.includes(id) ? rewards.filter(type => listed.includes(type) || legacyClaim) : [];
    if (claims.length) rewardClaims[id] = claims;
  }
  const claimed = cleared.filter(id => CAMPAIGN[id].rewards.length && rewardClaims[id]?.length === CAMPAIGN[id].rewards.length);
  for (const id of ids) {
    if (typeof p.best?.[id] === 'number' && Number.isFinite(p.best[id]) && p.best[id] > 0) best[id] = Math.round(p.best[id]);
    wins[id] = Math.floor(bounded(p.stats?.wins?.[id], 0, 1e9, 0));
  }
  return {
    version: 4,
    campaign:{cleared,claimed,rewardClaims},
    unlocked: Math.floor(bounded(p.unlocked, 1, LEVELS.length, 1)),
    sound: p.sound !== false,
    best,
    settings: {
      musicVolume: bounded(p.settings?.musicVolume, 0, 1, .35),
      sfxVolume: bounded(p.settings?.sfxVolume, 0, 1, .8),
      reducedEffects: p.settings?.reducedEffects === true,
      autoSun: p.settings?.autoSun === true,
    },
    stats: {
      games: Math.floor(bounded(p.stats?.games, 0, 1e9, 0)),
      totalKills: Math.floor(bounded(p.stats?.totalKills, 0, 1e9, 0)),
      wins,
      perfect: ids.filter(id => Array.isArray(p.stats?.perfect) && p.stats.perfect.includes(id)),
    },
  };
}
export function loadSave(storage) {
  try { return normalizeSave(JSON.parse(storage.getItem(SAVE_KEY) || '{}')); }
  catch { return normalizeSave(); }
}
export function persistSave(storage, save) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)); return true; }
  catch { return false; }
}
export function recordResult(save, { level, won, kills, time, perfect = false }) {
  save.stats.games++;
  save.stats.totalKills += Math.max(0, Math.floor(kills));
  if (won) {
    if (perfect && !save.stats.perfect.includes(level)) save.stats.perfect.push(level);
    save.stats.wins[level] = (save.stats.wins[level] || 0) + 1;
    save.best[level] = Math.min(save.best[level] || Infinity, Math.max(1, Math.round(time)));
  }
}
export class ChangeCache {
  constructor() { this.values = new Map(); }
  update(key, value, write) {
    if (this.values.has(key) && this.values.get(key) === value) return false;
    this.values.set(key, value); write(value); return true;
  }
  clear() { this.values.clear(); }
}

export function campaignUnlocked(save) {
  return LEVELS.find(({id}) => !save.campaign.claimed.includes(id))?.id ?? LEVELS.at(-1).id;
}

export function pendingCampaignReward(save) {
  const id = campaignUnlocked(save);
  return CAMPAIGN[id].rewards.length && save.campaign.cleared.includes(id) ? id : null;
}

export function remainingCampaignRewards(save, level = campaignUnlocked(save)) {
  if (!CAMPAIGN[level]?.rewards.length || save.campaign.claimed.includes(level)) return [];
  const claimed = new Set(save.campaign.rewardClaims?.[level] || []);
  return CAMPAIGN[level].rewards.filter(type => !claimed.has(type));
}

export function claimCampaignReward(save, level, type) {
  if (!CAMPAIGN[level]?.rewards.includes(type) || save.campaign.claimed.includes(level)) return false;
  save.campaign.rewardClaims ||= {};
  const claims = save.campaign.rewardClaims[level] ||= [];
  if (!claims.includes(type)) claims.push(type);
  const all = CAMPAIGN[level].rewards.every(item => claims.includes(item));
  if (all && !save.campaign.claimed.includes(level)) save.campaign.claimed.push(level);
  return true;
}

export function exportSaveCode(save) {
  const data = JSON.stringify(normalizeSave(save));
  return `${EXPORT_PREFIX}:${checksum(data)}:${btoa(data)}`;
}

export function importSaveCode(code) {
  try {
    if (typeof code !== 'string' || !code.trim()) return { ok:false, error:'存档码为空' };
    const [prefix, hash, payload] = code.trim().split(':');
    if (prefix !== EXPORT_PREFIX || !hash || !payload) return { ok:false, error:'不是有效的奶娃存档码' };
    const data = atob(payload);
    if (checksum(data) !== hash) return { ok:false, error:'存档码校验失败，可能被截断或改动' };
    const parsed = JSON.parse(data);
    if (!parsed || typeof parsed !== 'object' || !parsed.campaign || !parsed.stats) return { ok:false, error:'存档码缺少必要进度字段' };
    return { ok:true, save:normalizeSave(parsed) };
  } catch {
    return { ok:false, error:'存档码格式无效' };
  }
}
