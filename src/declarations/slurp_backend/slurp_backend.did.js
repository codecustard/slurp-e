export const idlFactory = ({ IDL }) => {
  const Result = IDL.Variant({ 'ok' : IDL.Null, 'err' : IDL.Text });
  const CaptionData = IDL.Record({
    'id' : IDL.Text,
    'url' : IDL.Text,
    'title' : IDL.Text,
    'wordCount' : IDL.Nat,
    'wasAiCleaned' : IDL.Bool,
    'summary' : IDL.Opt(IDL.Text),
    'savedAt' : IDL.Int,
    'summarizedAt' : IDL.Opt(IDL.Int),
    'cleanedText' : IDL.Text,
    'videoId' : IDL.Text,
  });
  const SaveCaptionRequest = IDL.Record({
    'url' : IDL.Text,
    'title' : IDL.Text,
    'wordCount' : IDL.Nat,
    'wasAiCleaned' : IDL.Bool,
    'summary' : IDL.Opt(IDL.Text),
    'cleanedText' : IDL.Text,
    'videoId' : IDL.Text,
  });
  const Result_1 = IDL.Variant({ 'ok' : IDL.Text, 'err' : IDL.Text });
  return IDL.Service({
    'deleteCaption' : IDL.Func([IDL.Text], [Result], []),
    'getCaption' : IDL.Func([IDL.Text], [IDL.Opt(CaptionData)], []),
    'getCaptionCount' : IDL.Func([], [IDL.Nat], ['query']),
    'getUserCaptions' : IDL.Func([], [IDL.Vec(CaptionData)], []),
    'getUserCount' : IDL.Func([], [IDL.Nat], ['query']),
    'saveCaption' : IDL.Func([SaveCaptionRequest], [Result_1], []),
    'updateCaptionSummary' : IDL.Func([IDL.Text, IDL.Text], [Result], []),
    'whoami' : IDL.Func([], [IDL.Principal], ['query']),
  });
};
export const init = ({ IDL }) => { return []; };
