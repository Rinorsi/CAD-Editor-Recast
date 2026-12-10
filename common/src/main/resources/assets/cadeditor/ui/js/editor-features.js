var EditorFeatureFiles = {
  "code": [
    "codeassist",
    "code"
  ],
  "command": [
    "cmdassist"
  ],
  "tree": [
    "nbttree"
  ],
  "image": [
    "imageart"
  ],
  "banner": [
    "banner"
  ],
  "changelog": [
    "changelog"
  ],
  "world": [
    "worldview",
    "worldentity",
    "genericview",
    "worldplayer",
    "worldplayerx",
    "vaultworld"
  ],
  "vault": [
    "vaultpages",
    "vault",
    "newitem"
  ],
  "history": [
    "history"
  ]
};

EditorScripts.feature = function (feature) {
  EditorFeatureFiles[feature].forEach(EditorScripts.load);
};
(function (global) {
  var entries = {
  "kCode": "code",
  "drawItemTree": "tree",
  "cmdAssistAttach": "command",
  "openImageArt": "image",
  "bannerPreview": "banner",
  "drawBannerPatterns": "banner",
  "wePropName": "world",
  "wePropVal": "world",
  "changelogSection": "changelog",
  "releaseNoteText": "changelog",
  "openVault": "vault",
  "openVaultSave": "vault",
  "openVaultSaveEntity": "vault",
  "openVaultImport": "vault",
  "openNewItem": "vault",
  "openNewItemDoc": "vault",
  "openHistory": "history",
  "enterHistoryMode": "history"
};
  Object.keys(entries).forEach(function (name) {
    var lazy = function () {
      EditorScripts.feature(entries[name]);
      var entry = global[name];
      if (entry === lazy || typeof entry !== 'function') throw new Error('Editor feature did not load: ' + name);
      return entry.apply(this, arguments);
    };
    global[name] = lazy;
  });
})(this);
