import type { Principal } from '@dfinity/principal';
import type { ActorMethod } from '@dfinity/agent';
import type { IDL } from '@dfinity/candid';

export interface CaptionData {
  'id' : string,
  'url' : string,
  'title' : string,
  'wordCount' : bigint,
  'wasAiCleaned' : boolean,
  'summary' : [] | [string],
  'savedAt' : bigint,
  'summarizedAt' : [] | [bigint],
  'cleanedText' : string,
  'videoId' : string,
}
export type Result = { 'ok' : null } |
  { 'err' : string };
export type Result_1 = { 'ok' : string } |
  { 'err' : string };
export interface SaveCaptionRequest {
  'url' : string,
  'title' : string,
  'wordCount' : bigint,
  'wasAiCleaned' : boolean,
  'summary' : [] | [string],
  'cleanedText' : string,
  'videoId' : string,
}
export interface _SERVICE {
  'deleteCaption' : ActorMethod<[string], Result>,
  'getCaption' : ActorMethod<[string], [] | [CaptionData]>,
  'getCaptionCount' : ActorMethod<[], bigint>,
  'getUserCaptions' : ActorMethod<[], Array<CaptionData>>,
  'getUserCount' : ActorMethod<[], bigint>,
  'saveCaption' : ActorMethod<[SaveCaptionRequest], Result_1>,
  'updateCaptionSummary' : ActorMethod<[string, string], Result>,
  'whoami' : ActorMethod<[], Principal>,
}
export declare const idlFactory: IDL.InterfaceFactory;
export declare const init: (args: { IDL: typeof IDL }) => IDL.Type[];
