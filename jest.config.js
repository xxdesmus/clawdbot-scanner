const { createDefaultPreset } = require("ts-jest");

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import("jest").Config} **/
module.exports = {
  testEnvironment: "node",
  transform: {
    ...tsJestTransformCfg,
  },
  testPathIgnorePatterns: ["/node_modules/", "\\.d\\.ts$"],
  transformIgnorePatterns: ["/node_modules/(?!p-limit|p-retry|yocto-queue)/"],
};
