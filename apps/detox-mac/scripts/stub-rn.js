export const Platform = { OS: 'ios', select: (o) => o.ios ?? o.default };
export const Appearance = { getColorScheme: () => 'light', addChangeListener: () => ({ remove() {} }) };
export const StyleSheet = { create: (s) => s, hairlineWidth: 1 };
export const Dimensions = { get: () => ({ width: 1200, height: 800 }), addEventListener: () => ({ remove() {} }) };
export default {};
