// في SDK 57 الـ babel-preset-expo بيضيف plugin الـ worklets (Reanimated 4) تلقائيًا
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      ["babel-preset-expo", { jsxImportSource: "nativewind" }],
      "nativewind/babel",
    ],
  };
};
