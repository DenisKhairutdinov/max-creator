export const storyLayout = {
  width: 1080,
  height: 1920,
  padding: 60,
  logoHeight: 124,
}

export const logoPositions = ['Внизу слева', 'Внизу по центру', 'Внизу справа']
export const wordmarkWidth = storyLayout.width / 2
export const photoHeight = (storyLayout.width * 6) / 5
export const modelTop = (height: number, fadeEnabled = true) =>
  height + (fadeEnabled ? -48 : 44)
