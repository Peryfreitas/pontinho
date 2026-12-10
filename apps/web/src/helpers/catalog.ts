/**
 * Optional on-device helpers (roadmap item 6). Each is a model she downloads once, by choice, from Hugging Face; it
 * then runs on her device, offline, and the picture never leaves it. Shared by the page and the worker that runs them.
 */
import type { BodyPlan } from '@pontinho/engine';

export type HelperId = 'cutout' | 'trace' | 'kind';
export const HELPER_IDS: HelperId[] = ['cutout', 'trace', 'kind'];

export interface Helper {
  /** The model's repository on Hugging Face. */
  repo: string;
  /** Its files, as the runtime asks for them (the 8-bit versions). */
  files: string[];
  /** The download, MB (the files above). */
  mb: number;
  licence: string;
}

export const HELPERS: Record<HelperId, Helper> = {
  // A better cut-out for busy, dark or photographed backgrounds.
  // Its config is given in code (worker.ts), so config.json is never downloaded.
  cutout: { repo: 'briaai/RMBG-1.4', files: ['preprocessor_config.json', 'onnx/model_quantized.onnx'], mb: 44, licence: 'BRIA RMBG-1.4 (non-commercial)' },
  // Tap to trace: the part under her finger, by shape as well as colour.
  trace: {
    repo: 'Xenova/slimsam-77-uniform',
    files: ['config.json', 'preprocessor_config.json', 'onnx/vision_encoder_quantized.onnx', 'onnx/prompt_encoder_mask_decoder_quantized.onnx'],
    mb: 14,
    licence: 'Apache-2.0',
  },
  // "What is it?": suggests the body plan, for her to confirm.
  kind: { repo: 'Xenova/clip-vit-base-patch32', files: ['config.json', 'preprocessor_config.json', 'onnx/vision_model_quantized.onnx'], mb: 89, licence: 'MIT' },
};

/** The runtime's engine (ONNX Runtime, WebAssembly), served with the app and kept with the first helper. */
export const ENGINE_MB = 14;
/** Where the helpers and the engine are kept on the device. */
export const CACHE_NAME = 'pontinho-helpers';
export const fileUrl = (repo: string, file: string) => `https://huggingface.co/${repo}/resolve/main/${file}`;

/** The body plans "What is it?" can suggest, in the order of the prompt table's scores. */
export type KindScores = { plan: BodyPlan; p: number }[];
