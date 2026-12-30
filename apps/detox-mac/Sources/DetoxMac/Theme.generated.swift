// Erzeugt von scripts/theme.mjs aus packages/ui/theme/tokens.ts (Look Kiez, hell und dunkel). Nicht von Hand ändern.
import SwiftUI

enum Palette {
  static let screen = dynamic(light: (0.9294, 0.9216, 0.8863, 1), dark: (0.2157, 0.2039, 0.1725, 1))
  static let surface = dynamic(light: (0.9725, 0.9686, 0.9529, 1), dark: (0.302, 0.2902, 0.2588, 1))
  static let lineRow = dynamic(light: (0.051, 0.0549, 0.098, 0.13), dark: (0.3882, 0.3765, 0.3451, 1))
  static let lineSection = dynamic(light: (0.051, 0.0549, 0.098, 0.28), dark: (0.9137, 0.902, 0.8667, 0.28))
  static let textPrimary = dynamic(light: (0.051, 0.0549, 0.098, 1), dark: (0.9137, 0.902, 0.8667, 1))
  static let textSecondary = dynamic(light: (0.3608, 0.3725, 0.4392, 1), dark: (0.7451, 0.7333, 0.6941, 1))
  static let onAccent = dynamic(light: (0.9725, 0.9686, 0.9529, 1), dark: (0.2157, 0.2039, 0.1725, 1))
  static let accent = dynamic(light: (0.051, 0.0549, 0.098, 1), dark: (0.9137, 0.902, 0.8667, 1))
  static let signal = dynamic(light: (0.7882, 0.2275, 0.1176, 1), dark: (0.9333, 0.6196, 0.4392, 1))
  static let marker = dynamic(light: (0.9412, 0.8235, 0.4, 1), dark: (0.8039, 0.7137, 0.3961, 1))
  static let toggleOff = dynamic(light: (0.9725, 0.9686, 0.9529, 1), dark: (0.549, 0.5333, 0.4941, 1))
}

enum TextStyles {
  static let headline = TextStyle(font: "SpaceGrotesk-Medium", size: 26, lineHeight: 30, tracking: -0.5)
  static let title = TextStyle(font: "SpaceGrotesk-Regular", size: 20, lineHeight: 24, tracking: 0)
  static let settingsHeading = TextStyle(font: "SpaceGrotesk-SemiBold", size: 20, lineHeight: 26, tracking: 0)
  static let body = TextStyle(font: "SpaceGrotesk-Regular", size: 15, lineHeight: 19, tracking: 0)
  static let bodyStrong = TextStyle(font: "SpaceGrotesk-SemiBold", size: 15, lineHeight: 19, tracking: 0)
  static let bodyLarge = TextStyle(font: "SpaceGrotesk-Regular", size: 17, lineHeight: 21, tracking: 0)
  static let hint = TextStyle(font: "SpaceGrotesk-Light", size: 15, lineHeight: 19, tracking: 0)
}

enum Space {
  static let s0: CGFloat = 0
  static let s2: CGFloat = 2
  static let s4: CGFloat = 4
  static let s6: CGFloat = 6
  static let s8: CGFloat = 8
  static let s12: CGFloat = 12
  static let s16: CGFloat = 16
  static let s20: CGFloat = 20
  static let s24: CGFloat = 24
  static let s32: CGFloat = 32
  static let s40: CGFloat = 40
  static let s48: CGFloat = 48
}

enum Radius {
  static let sm: CGFloat = 8
  static let md: CGFloat = 10
  static let lg: CGFloat = 12
  static let xl: CGFloat = 16
  static let post: CGFloat = 6
}
