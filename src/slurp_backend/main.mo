import Map "mo:base/HashMap";
import Principal "mo:base/Principal";
import Time "mo:base/Time";
import Array "mo:base/Array";
import Buffer "mo:base/Buffer";
import Result "mo:base/Result";
import Iter "mo:base/Iter";
import Nat "mo:base/Nat";
import Text "mo:base/Text";
import Int "mo:base/Int";

persistent actor SlurpBackend {

  // Types
  public type CaptionData = {
    id: Text;
    videoId: Text;
    title: Text;
    url: Text;
    cleanedText: Text;
    wordCount: Nat;
    wasAiCleaned: Bool;
    savedAt: Int;
    summary: ?Text;
    summarizedAt: ?Int;
  };

  public type SaveCaptionRequest = {
    videoId: Text;
    title: Text;
    url: Text;
    cleanedText: Text;
    wordCount: Nat;
    wasAiCleaned: Bool;
    summary: ?Text;
  };

  // Private state
  private var nextCaptionId : Nat = 0;
  private var captionEntries : [(Text, CaptionData)] = [];
  private var userCaptionEntries : [(Principal, [Text])] = [];

  private transient var captions = Map.fromIter<Text, CaptionData>(captionEntries.vals(), 10, Text.equal, Text.hash);
  private transient var userCaptions = Map.fromIter<Principal, [Text]>(userCaptionEntries.vals(), 10, Principal.equal, Principal.hash);

  // Upgrade hooks
  system func preupgrade() {
    captionEntries := Iter.toArray(captions.entries());
    userCaptionEntries := Iter.toArray(userCaptions.entries());
  };

  system func postupgrade() {
    captionEntries := [];
    userCaptionEntries := [];
  };

  // Helper functions
  private func generateCaptionId() : Text {
    nextCaptionId += 1;
    "caption_" # Nat.toText(nextCaptionId) # "_" # Int.toText(Time.now());
  };

  private func addCaptionToUser(caller: Principal, captionId: Text) {
    switch (userCaptions.get(caller)) {
      case (?existingCaptions) {
        let buffer = Buffer.fromArray<Text>(existingCaptions);
        buffer.add(captionId);
        userCaptions.put(caller, Buffer.toArray(buffer));
      };
      case null {
        userCaptions.put(caller, [captionId]);
      };
    };
  };

  // Public functions
  public shared(msg) func saveCaption(request: SaveCaptionRequest) : async Result.Result<Text, Text> {
    let caller = msg.caller;
    let captionId = generateCaptionId();

    let captionData: CaptionData = {
      id = captionId;
      videoId = request.videoId;
      title = request.title;
      url = request.url;
      cleanedText = request.cleanedText;
      wordCount = request.wordCount;
      wasAiCleaned = request.wasAiCleaned;
      savedAt = Time.now();
      summary = request.summary;
      summarizedAt = switch (request.summary) {
        case (?_) { ?Time.now() };
        case null { null };
      };
    };

    captions.put(captionId, captionData);
    addCaptionToUser(caller, captionId);

    #ok(captionId)
  };

  public shared(msg) func getUserCaptions() : async [CaptionData] {
    let caller = msg.caller;

    switch (userCaptions.get(caller)) {
      case (?captionIds) {
        let buffer = Buffer.Buffer<CaptionData>(captionIds.size());

        for (captionId in captionIds.vals()) {
          switch (captions.get(captionId)) {
            case (?captionData) {
              buffer.add(captionData);
            };
            case null { /* Skip missing captions */ };
          };
        };

        Buffer.toArray(buffer)
      };
      case null { [] };
    }
  };

  public shared(msg) func getCaption(captionId: Text) : async ?CaptionData {
    let caller = msg.caller;

    // Check if user owns this caption
    switch (userCaptions.get(caller)) {
      case (?captionIds) {
        let owns = Array.find<Text>(captionIds, func(id) = id == captionId);
        switch (owns) {
          case (?_) { captions.get(captionId) };
          case null { null };
        };
      };
      case null { null };
    }
  };

  public shared(msg) func deleteCaption(captionId: Text) : async Result.Result<(), Text> {
    let caller = msg.caller;

    // Check if user owns this caption
    switch (userCaptions.get(caller)) {
      case (?captionIds) {
        let owns = Array.find<Text>(captionIds, func(id) = id == captionId);
        switch (owns) {
          case (?_) {
            // Remove from captions map
            captions.delete(captionId);

            // Remove from user's caption list
            let filteredCaptions = Array.filter<Text>(captionIds, func(id) = id != captionId);
            userCaptions.put(caller, filteredCaptions);

            #ok(())
          };
          case null { #err("Caption not found or not owned by user") };
        };
      };
      case null { #err("No captions found for user") };
    }
  };

  public shared(msg) func updateCaptionSummary(captionId: Text, summary: Text) : async Result.Result<(), Text> {
    let caller = msg.caller;

    // Check if user owns this caption
    switch (userCaptions.get(caller)) {
      case (?captionIds) {
        let owns = Array.find<Text>(captionIds, func(id) = id == captionId);
        switch (owns) {
          case (?_) {
            switch (captions.get(captionId)) {
              case (?captionData) {
                let updatedCaption = {
                  captionData with
                  summary = ?summary;
                  summarizedAt = ?Time.now();
                };
                captions.put(captionId, updatedCaption);
                #ok(())
              };
              case null { #err("Caption not found") };
            };
          };
          case null { #err("Caption not found or not owned by user") };
        };
      };
      case null { #err("No captions found for user") };
    }
  };

  // Query functions
  public query func getCaptionCount() : async Nat {
    captions.size()
  };

  public query func getUserCount() : async Nat {
    userCaptions.size()
  };

  public query(msg) func whoami() : async Principal {
    msg.caller
  };
};
