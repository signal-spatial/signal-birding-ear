export type Species = {
  id: string
  common: string
  scientific: string
  note: string
  audioUrl: string
  audioPage: string
  audioCredit: string
  audioLicense: string
  callUrl?: string
  callPage?: string
  callCredit?: string
  callLicense?: string
  imageUrl: string
  imagePage: string
  imageCredit: string
  imageLicense: string
}

/** boxes are [minLat, maxLat, minLon, maxLon] */
export type Region = {
  id: string
  name: string
  continent: string
  blurb: string
  priority: number
  boxes: number[][]
  birds: string[]
}
