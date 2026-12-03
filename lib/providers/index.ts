import { TtsProvider, ProviderMeta } from "./types";
import { fish } from "./fish";
import { openai } from "./openai";
import { elevenlabs } from "./elevenlabs";
import { azure } from "./azure";
import { minimax } from "./minimax";
import { custom } from "./custom";

const REGISTRY: Record<string, TtsProvider> = {
  fish,
  openai,
  elevenlabs,
  azure,
  minimax,
  custom,
};

export function getProvider(id: string): TtsProvider | null {
  return REGISTRY[id] || null;
}

export function listProviders(): ProviderMeta[] {
  return Object.values(REGISTRY).map((p) => p.meta);
}

export function providerIds(): string[] {
  return Object.keys(REGISTRY);
}
