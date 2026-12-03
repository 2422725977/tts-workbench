// 供应商注册表：统一抽象多家 TTS 供应商
// 每个供应商声明：id、名称、文档、默认 baseUrl、鉴权方式、能力、以及合成/音色实现。

export type TtsFormat = "mp3" | "wav" | "opus" | "pcm" | "flac" | "aac";

export type SynthParams = {
  text: string;
  voice: string; // 供应商侧音色/模型 id
  model?: string; // 供应商侧模型 id（可选）
  format: TtsFormat;
  speed: number; // 0.5 ~ 2
  emotion?: string; // 情绪标签（部分供应商支持）
  extra?: Record<string, any>; // 供应商特有参数
};

export type SynthResult = {
  audio: ArrayBuffer;
  contentType: string;
};

export type Voice = {
  id: string;
  title: string;
  languages?: string[];
  visibility?: string;
  raw?: any;
};

export type ProviderField = {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  secret?: boolean; // 是否敏感（密钥）
  type?: "text" | "password" | "url";
};

export type ProviderMeta = {
  id: string;
  name: string;
  docsUrl: string;
  description: string;
  // 该供应商需要的配置字段（密钥、baseUrl 等），供控制台动态渲染
  fields: ProviderField[];
  // 能力声明
  capabilities: {
    voices: boolean; // 能否列出音色
    emotion: boolean; // 是否支持情绪标签
    formats: TtsFormat[];
    models?: string[]; // 可选模型列表
    clone?: boolean; // 是否支持上传音频克隆音色
  };
};

/** 克隆请求：上传一段参考音频，返回新的音色 id */
export type CloneParams = {
  title: string;
  audio: ArrayBuffer;
  filename: string;
  mimeType: string;
  description?: string;
  texts?: string[]; // 可选：参考音频对应的文本（部分供应商需要）
};

export type CloneResult = {
  id: string;
  title: string;
  raw?: any;
};

export type ProviderConfig = Record<string, string>;

export interface TtsProvider {
  meta: ProviderMeta;
  /** 合成一段文本，返回音频二进制 */
  synthesize(cfg: ProviderConfig, params: SynthParams): Promise<SynthResult>;
  /** 列出音色（可选） */
  listVoices?(cfg: ProviderConfig): Promise<Voice[]>;
  /** 上传音频克隆音色（可选） */
  cloneVoice?(cfg: ProviderConfig, params: CloneParams): Promise<CloneResult>;
}

export const CONTENT_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  opus: "audio/ogg",
  pcm: "audio/pcm",
  flac: "audio/flac",
  aac: "audio/aac",
};
