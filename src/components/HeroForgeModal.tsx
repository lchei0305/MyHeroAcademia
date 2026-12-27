import { useMemo, useState } from 'react';
import { Shuffle, Trash2, X } from 'lucide-react';
import {
  FACTION_LIST,
  PERSONALITIES,
  QUIRK_ELEMENT_COLORS,
  QUIRK_ELEMENT_LABELS,
} from '../sim/constants';
import type {
  CustomBackGear,
  CustomBodyBuild,
  CustomCostumeStyle,
  CustomEyeStyle,
  CustomFaceAccessory,
  CustomHairStyle,
  CustomHandGear,
  CustomHeadGear,
  CustomHeroTemplate,
  CustomMouthStyle,
  FactionId,
  QuirkElement,
  QuirkRank,
} from '../sim/types';
import { HeroPreview3D } from './HeroPreview3D';

interface HeroForgeModalProps {
  presets: CustomHeroTemplate[];
  onClose: () => void;
  onDeployClickMode: (template: CustomHeroTemplate) => void;
  onInstantDeploy: (template: CustomHeroTemplate) => void;
  onSavePreset: (template: CustomHeroTemplate) => void;
  onDeletePreset: (id: string) => void;
}

type StudioTab = 'basic' | 'face' | 'costume' | 'gear' | 'quirk';

const SKIN_SWATCHES = ['#fde4d2', '#f4ccb0', '#e3b08a', '#c68a5c', '#8d5b3c', '#f49ac2', '#cbd5e1'];
const HAIR_SWATCHES = ['#0f172a', '#14532d', '#facc15', '#dc2626', '#f8fafc', '#38bdf8', '#9333ea', '#f472b6', '#854d0e'];
const SUIT_SWATCHES = ['#1d4ed8', '#0f172a', '#047857', '#b91c1c', '#6d28d9', '#d97706', '#e2e8f0', '#0e7490'];
const ACCENT_SWATCHES = ['#f59e0b', '#e11d48', '#2563eb', '#10b981', '#a855f7', '#18181b', '#f8fafc', '#38bdf8'];
const EYE_SWATCHES = ['#16a34a', '#dc2626', '#0284c7', '#eab308', '#9333ea', '#0f172a', '#ec4899', '#06b6d4'];

const BODY_BUILDS: Array<{ id: CustomBodyBuild; label: string }> = [
  { id: 'slim', label: '纖細靈巧' },
  { id: 'standard', label: '標準均衡' },
  { id: 'athletic', label: '精壯運動' },
  { id: 'muscular', label: '魁梧肌肉' },
  { id: 'tall', label: '修長高挑' },
];

const HAIR_STYLES: Array<{ id: CustomHairStyle; label: string }> = [
  { id: 'spiky', label: '熱血刺蝟' },
  { id: 'deku_curls', label: '蓬鬆捲髮' },
  { id: 'bakugo_spikes', label: '爆裂尖刺' },
  { id: 'todoroki_split', label: '雙色分界' },
  { id: 'allmight_v', label: '和平V瀏海' },
  { id: 'bob', label: '俏麗鮑伯' },
  { id: 'long_back', label: '飄逸長髮' },
  { id: 'ponytail', label: '高馬尾' },
  { id: 'buns', label: '雙丸子頭' },
  { id: 'tall_mohawk', label: '搖滾飛機頭' },
  { id: 'afro_shaggy', label: '狂野碎髮' },
  { id: 'short', label: '俐落短髮' },
  { id: 'hood', label: '連帽兜帽' },
  { id: 'skull_helmet', label: '裝甲頭盔' },
];

const EYE_STYLES: Array<{ id: CustomEyeStyle; label: string }> = [
  { id: 'normal', label: '標準英氣' },
  { id: 'sharp', label: '銳利戰意' },
  { id: 'big', label: '閃亮大眼' },
  { id: 'cat', label: '野性貓瞳' },
  { id: 'glow', label: '異能發光' },
  { id: 'allmight', label: '深邃美漫' },
  { id: 'tired', label: '厭世三白' },
];

const MOUTH_STYLES: Array<{ id: CustomMouthStyle; label: string }> = [
  { id: 'grin', label: '陽光露齒' },
  { id: 'smile', label: '溫柔微笑' },
  { id: 'smirk', label: '自信壞笑' },
  { id: 'serious', label: '冷酷沉穩' },
  { id: 'shark', label: '鯊魚利齒' },
  { id: 'fang', label: '虎牙俏皮' },
];

const FACE_ACCESSORIES: Array<{ id: CustomFaceAccessory; label: string }> = [
  { id: 'none', label: '無飾品' },
  { id: 'domino_mask', label: '英雄眼罩' },
  { id: 'visor', label: '光能目鏡' },
  { id: 'glasses', label: '知性眼鏡' },
  { id: 'half_mask', label: '戰術面罩' },
  { id: 'scar_eye', label: '眼部刀疤' },
  { id: 'scar_burn', label: '左臉灼痕' },
  { id: 'freckles', label: '元氣雀斑' },
];

const COSTUME_STYLES: Array<{ id: CustomCostumeStyle; label: string }> = [
  { id: 'hero_suit', label: '經典英雄裝' },
  { id: 'ua_uniform', label: '雄英制服' },
  { id: 'tactical_armor', label: '重裝機甲' },
  { id: 'trench_coat', label: '長版風衣' },
  { id: 'stealth_ops', label: '暗影潛行服' },
  { id: 'streetwear', label: '潮流街頭裝' },
];

const BACK_GEARS: Array<{ id: CustomBackGear; label: string }> = [
  { id: 'none', label: '無背飾' },
  { id: 'cape', label: '英雄披風' },
  { id: 'wings', label: '疾風雙翼' },
  { id: 'jetpack', label: '推進噴射包' },
  { id: 'scarf', label: '捕縛長圍巾' },
  { id: 'tail', label: '強韌尾巴' },
  { id: 'katana', label: '交叉雙刀' },
];

const HEAD_GEARS: Array<{ id: CustomHeadGear; label: string }> = [
  { id: 'none', label: '無頭飾' },
  { id: 'horns', label: '異能雙角' },
  { id: 'rabbit_ears', label: '戰兔長耳' },
  { id: 'crown', label: '王者皇冠' },
  { id: 'halo', label: '懸浮光環' },
  { id: 'tophat', label: '魔術高帽' },
];

const HAND_GEARS: Array<{ id: CustomHandGear; label: string }> = [
  { id: 'none', label: '徒手' },
  { id: 'gauntlets', label: '重型護腕' },
  { id: 'flame_aura', label: '烈焰纏繞' },
  { id: 'ice_aura', label: '寒冰結晶' },
  { id: 'blade', label: '光能臂刃' },
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function HeroForgeModal({
  presets,
  onClose,
  onDeployClickMode,
  onInstantDeploy,
  onSavePreset,
  onDeletePreset,
}: HeroForgeModalProps) {
  const [tab, setTab] = useState<StudioTab>('face');

  const [name, setName] = useState('蒼穹 曙光');
  const [title, setTitle] = useState('新世代象徵');
  const [gender, setGender] = useState<'M' | 'F'>('M');
  const [role, setRole] = useState<'hero' | 'villain'>('hero');
  const [factionId, setFactionId] = useState<FactionId>('alliance');
  const [personality, setPersonality] = useState<string>(PERSONALITIES[0]);

  const [quirkName, setQuirkName] = useState('蒼炎傳承');
  const [signatureMove, setSignatureMove] = useState('Plus Ultra 蒼穹破曉');
  const [quirkElement, setQuirkElement] = useState<QuirkElement>('fire');
  const [quirkRank, setQuirkRank] = useState<QuirkRank>('S');

  // Detailed appearance state
  const [bodyBuild, setBodyBuild] = useState<CustomBodyBuild>('athletic');
  const [skinTone, setSkinTone] = useState('#f4ccb0');
  const [hairStyle, setHairStyle] = useState<CustomHairStyle>('spiky');
  const [hairColor, setHairColor] = useState('#facc15');
  const [hairSecondaryColor, setHairSecondaryColor] = useState('#dc2626');
  const [eyeStyle, setEyeStyle] = useState<CustomEyeStyle>('sharp');
  const [eyeColor, setEyeColor] = useState('#0284c7');
  const [rightEyeColor, setRightEyeColor] = useState('#0284c7');
  const [heterochromia, setHeterochromia] = useState(false);
  const [mouthStyle, setMouthStyle] = useState<CustomMouthStyle>('grin');
  const [faceAccessory, setFaceAccessory] = useState<CustomFaceAccessory>('none');

  const [costumeStyle, setCostumeStyle] = useState<CustomCostumeStyle>('hero_suit');
  const [suitColor, setSuitColor] = useState('#1d4ed8');
  const [suitSecondaryColor, setSuitSecondaryColor] = useState('#0f172a');
  const [bootsColor, setBootsColor] = useState('#dc2626');
  const [capeColor, setCapeColor] = useState('#f59e0b');
  const [auraColor, setAuraColor] = useState('#38bdf8');

  const [backGear, setBackGear] = useState<CustomBackGear>('cape');
  const [headGear, setHeadGear] = useState<CustomHeadGear>('none');
  const [handGear, setHandGear] = useState<CustomHandGear>('gauntlets');

  const previewTemplate: CustomHeroTemplate = useMemo(
    () => ({
      id: 'preview',
      name: name.trim() || '無名傳說',
      title: title.trim(),
      gender,
      factionId,
      role,
      personality,
      quirkName: quirkName.trim() || '傳說個性',
      signatureMove: signatureMove.trim() || undefined,
      quirkElement,
      quirkRank,
      suitColor,
      suitSecondaryColor,
      bootsColor,
      capeColor,
      auraColor,
      alignment: role === 'hero' ? 92 : -90,
      bodyBuild,
      skinTone,
      hairStyle,
      hairColor,
      hairSecondaryColor,
      eyeStyle,
      eyeColor,
      rightEyeColor: heterochromia ? rightEyeColor : eyeColor,
      mouthStyle,
      faceAccessory,
      costumeStyle,
      backGear,
      headGear,
      handGear,
    }),
    [
      name, title, gender, factionId, role, personality, quirkName, signatureMove,
      quirkElement, quirkRank, suitColor, suitSecondaryColor, bootsColor, capeColor,
      auraColor, bodyBuild, skinTone, hairStyle, hairColor, hairSecondaryColor,
      eyeStyle, eyeColor, rightEyeColor, heterochromia, mouthStyle, faceAccessory,
      costumeStyle, backGear, headGear, handGear,
    ]
  );

  const buildTemplate = (): CustomHeroTemplate => ({
    ...previewTemplate,
    id: `custom-${Date.now()}`,
  });

  const applyPreset = (p: CustomHeroTemplate) => {
    setName(p.name);
    setTitle(p.title);
    setGender(p.gender ?? 'M');
    setRole(p.role);
    setFactionId(p.factionId);
    setPersonality(p.personality);
    setQuirkName(p.quirkName);
    setSignatureMove(p.signatureMove ?? 'Plus Ultra 閃擊');
    setQuirkElement(p.quirkElement);
    setQuirkRank(p.quirkRank);
    setSuitColor(p.suitColor);
    setSuitSecondaryColor(p.suitSecondaryColor ?? '#1e293b');
    setBootsColor(p.bootsColor ?? '#111827');
    setCapeColor(p.capeColor);
    setAuraColor(p.auraColor);
    setBodyBuild(p.bodyBuild ?? 'standard');
    setSkinTone(p.skinTone ?? '#f4ccb0');
    setHairStyle(
      p.hairStyle ??
        (p.heroStyle === 'allmight'
          ? 'allmight_v'
          : p.heroStyle === 'dual'
          ? 'todoroki_split'
          : p.heroStyle === 'mask'
          ? 'skull_helmet'
          : 'spiky')
    );
    setHairColor(p.hairColor ?? p.capeColor);
    setHairSecondaryColor(p.hairSecondaryColor ?? '#dc2626');
    setEyeStyle(p.eyeStyle ?? (p.role === 'villain' ? 'sharp' : 'normal'));
    setEyeColor(p.eyeColor ?? p.auraColor);
    setRightEyeColor(p.rightEyeColor ?? p.eyeColor ?? p.auraColor);
    setHeterochromia(!!(p.rightEyeColor && p.eyeColor && p.rightEyeColor !== p.eyeColor));
    setMouthStyle(p.mouthStyle ?? (p.role === 'villain' ? 'smirk' : 'grin'));
    setFaceAccessory(p.faceAccessory ?? 'none');
    setCostumeStyle(p.costumeStyle ?? 'hero_suit');
    setBackGear(p.backGear ?? (p.heroStyle === 'wings' ? 'wings' : 'cape'));
    setHeadGear(p.headGear ?? 'none');
    setHandGear(p.handGear ?? 'none');
  };

  const handleRandomize = () => {
    const el = pick(Object.keys(QUIRK_ELEMENT_LABELS) as QuirkElement[]);
    setGender(Math.random() < 0.5 ? 'M' : 'F');
    setBodyBuild(pick(BODY_BUILDS).id);
    setSkinTone(pick(SKIN_SWATCHES));
    setHairStyle(pick(HAIR_STYLES).id);
    setHairColor(pick(HAIR_SWATCHES));
    setHairSecondaryColor(pick(HAIR_SWATCHES));
    setEyeStyle(pick(EYE_STYLES).id);
    const e1 = pick(EYE_SWATCHES);
    const e2 = pick(EYE_SWATCHES);
    setEyeColor(e1);
    setRightEyeColor(e2);
    setHeterochromia(Math.random() < 0.28);
    setMouthStyle(pick(MOUTH_STYLES).id);
    setFaceAccessory(pick(FACE_ACCESSORIES).id);
    setCostumeStyle(pick(COSTUME_STYLES).id);
    setSuitColor(pick(SUIT_SWATCHES));
    setSuitSecondaryColor(pick(SUIT_SWATCHES));
    setBootsColor(pick(ACCENT_SWATCHES));
    setCapeColor(pick(ACCENT_SWATCHES));
    setBackGear(pick(BACK_GEARS).id);
    setHeadGear(pick(HEAD_GEARS).id);
    setHandGear(pick(HAND_GEARS).id);
    setQuirkElement(el);
    setAuraColor(QUIRK_ELEMENT_COLORS[el]);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2 sm:p-4"
      style={{ backgroundColor: 'rgba(5, 8, 15, 0.80)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col comic-panel text-slate-100 overflow-hidden"
        style={{ backgroundColor: '#0c1324' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Manga Studio Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-amber-400 text-slate-950 border-b-2 border-slate-950">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2 py-0.5 text-xs font-black tracking-wider uppercase bg-slate-950 text-amber-300 -skew-x-6 shrink-0">
              HERO STUDIO
            </span>
            <h2 className="text-base sm:text-lg font-black tracking-wide truncate">
              自創英雄 3D 造型工坊
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRandomize}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-black bg-slate-950 text-amber-300 hover:bg-slate-800 rounded comic-btn cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" />
              <span>隨機造型</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded bg-slate-950/15 hover:bg-slate-950/30 cursor-pointer"
              aria-label="關閉"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Split Layout: Live 3D Turntable + Tabbed Customization */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* Left Column: 3D Preview + Saved Presets */}
          <div className="w-full md:w-[300px] lg:w-[330px] shrink-0 flex flex-col border-b-2 md:border-b-0 md:border-r-2 border-slate-950 bg-[#0a101f]">
            <div className="h-[220px] md:flex-1 md:min-h-[290px]">
              <HeroPreview3D template={previewTemplate} />
            </div>

            {/* Compact Live Identity Banner + Presets */}
            <div className="p-3 border-t-2 border-slate-950 space-y-2 bg-[#0f172a]">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-black text-white truncate">{previewTemplate.name}</div>
                  <div className="text-[11px] text-amber-300 truncate">
                    {previewTemplate.title || '新世代英雄'} · {previewTemplate.quirkName} ({quirkRank})
                  </div>
                </div>
                <span
                  className="px-2 py-0.5 text-[10px] font-black rounded border border-slate-950 shrink-0"
                  style={{
                    backgroundColor: role === 'hero' ? '#38bdf8' : '#f43f5e',
                    color: '#05080f',
                  }}
                >
                  {role === 'hero' ? '英雄' : '反派'}
                </span>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-0.5">
                {presets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-1 px-2 py-1 rounded border border-slate-700 bg-slate-900 hover:border-amber-400 shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => applyPreset(p)}
                      className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200 hover:text-white cursor-pointer whitespace-nowrap"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-950"
                        style={{ backgroundColor: p.auraColor }}
                      />
                      <span>{p.name}</span>
                    </button>
                    {!p.id.startsWith('preset-') && (
                      <button
                        type="button"
                        onClick={() => onDeletePreset(p.id)}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                        aria-label="刪除範本"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Tabs + Detailed Controls */}
          <div className="flex-1 flex flex-col min-h-0">
            <div className="grid grid-cols-5 gap-1 p-2 bg-[#090e1a] border-b-2 border-slate-950">
              {(
                [
                  ['basic', '基本'],
                  ['face', '臉型髮型'],
                  ['costume', '服裝體型'],
                  ['gear', '裝備配件'],
                  ['quirk', '個性招式'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setTab(k)}
                  className={`py-2 px-1 text-[11px] sm:text-xs font-black rounded border-2 border-slate-950 cursor-pointer whitespace-nowrap transition-colors ${
                    tab === k
                      ? 'bg-sky-400 text-slate-950 shadow-[2px_2px_0_#05080f]'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto thin-scroll p-4 space-y-4">
              {tab === 'basic' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="space-y-1">
                    <span className="text-xs font-bold text-slate-300">角色姓名</span>
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={16}
                      className="w-full px-3 py-2 rounded bg-slate-900 border-2 border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-xs font-bold text-slate-300">英雄／魔王稱號</span>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      maxLength={14}
                      className="w-full px-3 py-2 rounded bg-slate-900 border-2 border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                    />
                  </label>

                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-300">性別體態</span>
                    <div className="grid grid-cols-2 gap-2">
                      {([['M', '男性'], ['F', '女性']] as const).map(([g, label]) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGender(g)}
                          className={`py-2 text-xs font-black rounded border-2 border-slate-950 cursor-pointer ${
                            gender === g ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-300">陣營立場</span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRole('hero');
                          if (factionId === 'syndicate') setFactionId('alliance');
                        }}
                        className={`py-2 text-xs font-black rounded border-2 border-slate-950 cursor-pointer ${
                          role === 'hero' ? 'bg-sky-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        守護英雄
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRole('villain');
                          setFactionId('syndicate');
                        }}
                        className={`py-2 text-xs font-black rounded border-2 border-slate-950 cursor-pointer ${
                          role === 'villain' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        混沌反派
                      </button>
                    </div>
                  </div>

                  <label className="space-y-1">
                    <span className="text-xs font-bold text-slate-300">所屬勢力</span>
                    <select
                      value={factionId}
                      onChange={(e) => setFactionId(e.target.value as FactionId)}
                      className="w-full px-3 py-2 rounded bg-slate-900 border-2 border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                    >
                      {FACTION_LIST.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-xs font-bold text-slate-300">性格特質</span>
                    <select
                      value={personality}
                      onChange={(e) => setPersonality(e.target.value)}
                      className="w-full px-3 py-2 rounded bg-slate-900 border-2 border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                    >
                      {PERSONALITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}

              {tab === 'face' && (
                <div className="space-y-4">
                  <ColorPickerRow label="膚色（含異形系）" value={skinTone} swatches={SKIN_SWATCHES} onChange={setSkinTone} />

                  <OptionGrid label="3D 髮型造型（14款）" value={hairStyle} options={HAIR_STYLES} onChange={setHairStyle} cols="grid-cols-3 sm:grid-cols-4" />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ColorPickerRow label="主髮色" value={hairColor} swatches={HAIR_SWATCHES} onChange={setHairColor} />
                    <ColorPickerRow label="挑染／雙色副髮色" value={hairSecondaryColor} swatches={HAIR_SWATCHES} onChange={setHairSecondaryColor} />
                  </div>

                  <OptionGrid label="動漫眼型" value={eyeStyle} options={EYE_STYLES} onChange={setEyeStyle} cols="grid-cols-3 sm:grid-cols-4" />

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">瞳色設定</span>
                      <label className="flex items-center gap-1.5 text-xs font-bold text-amber-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={heterochromia}
                          onChange={(e) => setHeterochromia(e.target.checked)}
                          className="accent-amber-400"
                        />
                        <span>開啟雙色異色瞳</span>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <ColorPickerRow label={heterochromia ? '左眼瞳色' : '雙眼瞳色'} value={eyeColor} swatches={EYE_SWATCHES} onChange={setEyeColor} />
                      {heterochromia && (
                        <ColorPickerRow label="右眼瞳色" value={rightEyeColor} swatches={EYE_SWATCHES} onChange={setRightEyeColor} />
                      )}
                    </div>
                  </div>

                  <OptionGrid label="嘴型表情" value={mouthStyle} options={MOUTH_STYLES} onChange={setMouthStyle} cols="grid-cols-3" />
                  <OptionGrid label="臉部面罩／傷疤／飾品" value={faceAccessory} options={FACE_ACCESSORIES} onChange={setFaceAccessory} cols="grid-cols-2 sm:grid-cols-4" />
                </div>
              )}

              {tab === 'costume' && (
                <div className="space-y-4">
                  <OptionGrid label="體格體型" value={bodyBuild} options={BODY_BUILDS} onChange={setBodyBuild} cols="grid-cols-3 sm:grid-cols-5" />
                  <OptionGrid label="服裝類型（6大風格）" value={costumeStyle} options={COSTUME_STYLES} onChange={setCostumeStyle} cols="grid-cols-2 sm:grid-cols-3" />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <ColorPickerRow label="戰衣主色" value={suitColor} swatches={SUIT_SWATCHES} onChange={setSuitColor} />
                    <ColorPickerRow label="褲裝／內搭輔色" value={suitSecondaryColor} swatches={SUIT_SWATCHES} onChange={setSuitSecondaryColor} />
                    <ColorPickerRow label="戰靴顏色" value={bootsColor} swatches={ACCENT_SWATCHES} onChange={setBootsColor} />
                    <ColorPickerRow label="腰帶／肩甲／披風點綴色" value={capeColor} swatches={ACCENT_SWATCHES} onChange={setCapeColor} />
                  </div>
                </div>
              )}

              {tab === 'gear' && (
                <div className="space-y-4">
                  <OptionGrid label="背部裝備（披風／飛翼／噴射包／雙刀）" value={backGear} options={BACK_GEARS} onChange={setBackGear} cols="grid-cols-2 sm:grid-cols-4" />
                  <OptionGrid label="頭部配件（雙角／兔耳／光環／皇冠）" value={headGear} options={HEAD_GEARS} onChange={setHeadGear} cols="grid-cols-2 sm:grid-cols-3" />
                  <OptionGrid label="手部武裝／異能纏繞" value={handGear} options={HAND_GEARS} onChange={setHandGear} cols="grid-cols-2 sm:grid-cols-3" />
                  <ColorPickerRow label="披風與裝備主色" value={capeColor} swatches={ACCENT_SWATCHES} onChange={setCapeColor} />
                </div>
              )}

              {tab === 'quirk' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <label className="space-y-1">
                      <span className="text-xs font-bold text-slate-300">個性名稱</span>
                      <input
                        value={quirkName}
                        onChange={(e) => setQuirkName(e.target.value)}
                        maxLength={14}
                        className="w-full px-3 py-2 rounded bg-slate-900 border-2 border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-bold text-slate-300">專屬必殺技名稱（手動操控時施放！）</span>
                      <input
                        value={signatureMove}
                        onChange={(e) => setSignatureMove(e.target.value)}
                        maxLength={18}
                        className="w-full px-3 py-2 rounded bg-slate-900 border-2 border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs font-bold text-slate-300">個性屬性</span>
                      <select
                        value={quirkElement}
                        onChange={(e) => {
                          const el = e.target.value as QuirkElement;
                          setQuirkElement(el);
                          setAuraColor(QUIRK_ELEMENT_COLORS[el]);
                        }}
                        className="w-full px-3 py-2 rounded bg-slate-900 border-2 border-slate-700 text-sm font-bold text-white focus:outline-none focus:border-amber-400"
                      >
                        {(Object.keys(QUIRK_ELEMENT_LABELS) as QuirkElement[]).map((k) => (
                          <option key={k} value={k}>
                            {QUIRK_ELEMENT_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-slate-300">個性強度階級</span>
                      <div className="grid grid-cols-3 gap-2">
                        {(['A', 'S', 'EX'] as QuirkRank[]).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setQuirkRank(r)}
                            className={`py-2 text-xs font-mono font-black rounded border-2 border-slate-950 cursor-pointer ${
                              quirkRank === r
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  <ColorPickerRow label="個性光環與招式特效色" value={auraColor} swatches={ACCENT_SWATCHES} onChange={setAuraColor} />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 border-t-2 border-slate-950 bg-[#080d18]">
          <button
            type="button"
            onClick={() => onSavePreset(buildTemplate())}
            className="px-3 py-2 text-xs font-black text-slate-200 bg-slate-800 hover:bg-slate-700 rounded comic-btn cursor-pointer whitespace-nowrap"
          >
            儲存造型範本
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onInstantDeploy(buildTemplate())}
              className="px-3.5 py-2 text-xs font-black text-white bg-sky-600 hover:bg-sky-500 rounded comic-btn cursor-pointer whitespace-nowrap"
            >
              立即隨機降臨
            </button>
            <button
              type="button"
              onClick={() => onDeployClickMode(buildTemplate())}
              className="px-4 py-2 text-xs font-black text-slate-950 bg-amber-400 hover:bg-amber-300 rounded comic-btn cursor-pointer whitespace-nowrap"
            >
              在地圖指定降臨地點！
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function OptionGrid<T extends string>({
  label,
  value,
  options,
  onChange,
  cols,
}: {
  label: string;
  value: T;
  options: Array<{ id: T; label: string }>;
  onChange: (v: T) => void;
  cols: string;
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-bold text-slate-300">{label}</span>
      <div className={`grid ${cols} gap-1.5`}>
        {options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`py-1.5 px-2 text-[11px] font-bold rounded border-2 border-slate-950 cursor-pointer whitespace-nowrap truncate transition-colors ${
              value === opt.id
                ? 'bg-amber-400 text-slate-950 shadow-[2px_2px_0_#05080f]'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ColorPickerRow({
  label,
  value,
  swatches,
  onChange,
}: {
  label: string;
  value: string;
  swatches: string[];
  onChange: (c: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-300">{label}</span>
        <label className="flex items-center gap-1 text-[10px] font-mono text-slate-400 cursor-pointer">
          <span>自選</span>
          <input
            type="color"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-5 h-5 rounded border border-slate-600 bg-transparent cursor-pointer"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {swatches.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            className={`w-6 h-6 rounded border-2 border-slate-950 cursor-pointer transition-transform ${
              value.toLowerCase() === hex.toLowerCase()
                ? 'scale-115 ring-2 ring-amber-400'
                : 'opacity-85 hover:opacity-100'
            }`}
            style={{ backgroundColor: hex }}
            aria-label={`${label} ${hex}`}
          />
        ))}
      </div>
    </div>
  );
}
