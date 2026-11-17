import type { BasefitApi } from './index'

declare global {
  interface Window {
    basefit: BasefitApi
  }
}

export {}
