export const ARABIC_OBJECT_MAP: Record<string, string> = {
  person: 'شخص',
  bicycle: 'دراجة هوائية',
  car: 'سيارة',
  motorcycle: 'دراجة نارية',
  airplane: 'طائرة',
  bus: 'حافلة',
  train: 'قطار',
  truck: 'شاحنة',
  boat: 'قارب',
  'traffic light': 'إشارة مرور',
  'fire hydrant': 'صنبور حريق',
  'stop sign': 'لافتة توقف',
  'parking meter': 'عداد موقف',
  bench: 'مقعد',
  bird: 'طائر',
  cat: 'قطة',
  dog: 'كلب',
  horse: 'حصان',
  sheep: 'خروف',
  cow: 'بقرة',
  elephant: 'فيل',
  bear: 'دب',
  zebra: 'حمار وحشي',
  giraffe: 'زرافة',
  backpack: 'حقيبة ظهر',
  umbrella: 'مظلة',
  handbag: 'حقيبة يد',
  tie: 'ربطة عنق',
  suitcase: 'حقيبة سفر',
  frisbee: 'قرص طائر',
  skis: 'زلاجات',
  snowboard: 'لوح تزلج',
  'sports ball': 'كرة رياضية',
  kite: 'طائرة ورقية',
  'baseball bat': 'مضرب بيسبول',
  'baseball glove': 'قفاز بيسبول',
  skateboard: 'لوح تزلج',
  surfboard: 'لوح ركوب أمواج',
  'tennis racket': 'مضرب تنس',
  bottle: 'زجاجة',
  'wine glass': 'كأس زجاجي',
  cup: 'كوب',
  fork: 'شوكة',
  knife: 'سكين',
  spoon: 'ملعقة',
  bowl: 'وعاء',
  banana: 'موزة',
  apple: 'تفاحة',
  sandwich: 'شطيرة',
  orange: 'برتقالة',
  broccoli: 'بروكلي',
  carrot: 'جزرة',
  'hot dog': 'هوت دوغ',
  pizza: 'بيتزا',
  donut: 'دونات',
  cake: 'كعكة',
  chair: 'كرسي',
  couch: 'أريكة',
  'potted plant': 'نبات زينة',
  bed: 'سرير',
  'dining table': 'طاولة طعام',
  toilet: 'مرحاض',
  tv: 'شاشة عرض',
  laptop: 'حاسوب محمول',
  mouse: 'فأرة تحكم',
  remote: 'جهاز تحكم',
  keyboard: 'لوحة مفاتيح',
  'cell phone': 'هاتف ذكي',
  microwave: 'ميكروويف',
  oven: 'فرن',
  toaster: 'محمصة',
  sink: 'حوض',
  refrigerator: 'ثلاجة',
  book: 'كتاب',
  clock: 'ساعة',
  vase: 'مزهرية',
  scissors: 'مقص',
  'teddy bear': 'دمية دب',
  'hair drier': 'مجفف شعر',
  toothbrush: 'فرشاة أسنان',
};

export function translateObject(cls: string): string {
  return ARABIC_OBJECT_MAP[cls] || cls;
}

export interface EmotionMeta {
  label: string;
  hex: string;
  textClass: string;
  borderClass: string;
  barGradient: string;
}

export const EMOTION_META: Record<string, EmotionMeta> = {
  neutral: {
    label: 'محايد · مستقر',
    hex: '#00FF41',
    textClass: 'text-[#00FF41]',
    borderClass: 'border-[#00FF41]/45',
    barGradient: 'from-[#00FF41] to-[#00F0FF]',
  },
  happy: {
    label: 'سعيد · إيجابي',
    hex: '#00F0FF',
    textClass: 'text-[#00F0FF]',
    borderClass: 'border-[#00F0FF]/55',
    barGradient: 'from-[#00F0FF] to-[#00FF41]',
  },
  sadness: {
    label: 'حزين · منخفض',
    hex: '#60A5FA',
    textClass: 'text-sky-300',
    borderClass: 'border-sky-400/50',
    barGradient: 'from-sky-400 to-indigo-400',
  },
  surprised: {
    label: 'مندهش · تنبيه',
    hex: '#D946EF',
    textClass: 'text-fuchsia-300',
    borderClass: 'border-fuchsia-400/55',
    barGradient: 'from-fuchsia-400 to-[#00F0FF]',
  },
  angry: {
    label: 'غاضب · حرج',
    hex: '#FF2244',
    textClass: 'text-rose-400',
    borderClass: 'border-rose-500/60',
    barGradient: 'from-[#FF2244] to-amber-500',
  },
  fear: {
    label: 'خائف · توتر',
    hex: '#FFB000',
    textClass: 'text-amber-300',
    borderClass: 'border-amber-400/60',
    barGradient: 'from-amber-400 to-[#FF2244]',
  },
  disgust: {
    label: 'مشمئز · رفض',
    hex: '#A855F7',
    textClass: 'text-purple-300',
    borderClass: 'border-purple-400/60',
    barGradient: 'from-purple-400 to-fuchsia-400',
  },
};

export function getEmotionMeta(emotion: string): EmotionMeta {
  return EMOTION_META[emotion] || EMOTION_META.neutral;
}

export function getObjectColor(cls: string): { hex: string; rgba: (alpha: number) => string } {
  let hex = '#00FF41';
  if (cls === 'person') {
    hex = '#00FF41';
  } else if (['cell phone', 'laptop', 'tv', 'keyboard', 'mouse', 'remote'].includes(cls)) {
    hex = '#00F0FF';
  } else if (['cup', 'bottle', 'bowl', 'wine glass', 'book', 'clock'].includes(cls)) {
    hex = '#D946EF';
  } else if (['chair', 'couch', 'bed', 'dining table', 'potted plant'].includes(cls)) {
    hex = '#FFB000';
  } else if (['car', 'bus', 'truck', 'motorcycle', 'bicycle'].includes(cls)) {
    hex = '#FF2244';
  }

  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  return {
    hex,
    rgba: (alpha: number) => `rgba(${r}, ${g}, ${b}, ${alpha})`,
  };
}

export function translateVibeToArabic(vibe: string): string {
  const lower = vibe.toLowerCase();
  const parts: string[] = [];

  if (lower.includes('cyberpunk') || lower.includes('electronic') || lower.includes('synth')) {
    parts.push('موجات سايبر مشفّرة');
  } else if (lower.includes('tribal') || lower.includes('rhythmic')) {
    parts.push('إيقاع مراقبة نابض');
  } else if (lower.includes('jazz') || lower.includes('coffee')) {
    parts.push('جاز ليلي خافت');
  } else if (lower.includes('acoustic') || lower.includes('guitar')) {
    parts.push('أوتار أكوستيك نقية');
  } else if (lower.includes('piano') || lower.includes('classical')) {
    parts.push('بيانو تحليلي عميق');
  } else if (lower.includes('flute') || lower.includes('nature')) {
    parts.push('رنين أثيري هادئ');
  } else if (lower.includes('lofi')) {
    parts.push('تردد لو-فاي متوازن');
  } else {
    parts.push('ذبذبة ماتركس محيطية');
  }

  if (lower.includes('melancholy') || lower.includes('sad')) {
    parts.push('بنبرة شجية');
  } else if (lower.includes('angry') || lower.includes('tense') || lower.includes('fear') || lower.includes('dissonant')) {
    parts.push('بتوتر تكتيكي حاد');
  } else if (lower.includes('happy') || lower.includes('playful')) {
    parts.push('بإشارة مشرقة');
  } else if (lower.includes('surprised')) {
    parts.push('بتسارع طيفي');
  } else if (lower.includes('calm') || lower.includes('relaxing') || lower.includes('quiet')) {
    parts.push('باستقرار تام');
  }

  return parts.join(' · ');
}
