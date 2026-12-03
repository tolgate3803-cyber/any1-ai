import { TarotCardData, TarotSuit } from './tarotCards';

import cardBackImg from '../assets/images/tarot_card_back_1795959948224.jpg';

import major0Img from '../assets/images/tarot_major_fool_1795959953574.jpg';
import major1Img from '../assets/images/tarot_major_magician_1795959952009.jpg';
import major2Img from '../assets/images/tarot_major_priestess_1795959953339.jpg';
import major3Img from '../assets/images/tarot_major_empress_1795959954919.jpg';
import major4Img from '../assets/images/tarot_major_emperor_1795960018642.jpg';
import major5Img from '../assets/images/tarot_major_hierophant_1795960019232.jpg';
import major6Img from '../assets/images/tarot_major_lovers_1795960018917.jpg';
import major7Img from '../assets/images/tarot_major_chariot_1795960018296.jpg';
import major8Img from '../assets/images/tarot_major_strength_1795960020228.jpg';
import major9Img from '../assets/images/tarot_major_hermit_1795960019884.jpg';
import major10Img from '../assets/images/tarot_major_wheel_1795960020746.jpg';
import major11Img from '../assets/images/tarot_major_justice_1795960021107.jpg';
import major12Img from '../assets/images/tarot_major_hanged_1795960021133.jpg';
import major13Img from '../assets/images/tarot_major_death_1795960042276.jpg';
import major14Img from '../assets/images/tarot_major_temperance_1795960040829.jpg';
import major15Img from '../assets/images/tarot_major_devil_1795960088348.jpg';
import major16Img from '../assets/images/tarot_major_tower_1795960087808.jpg';
import major17Img from '../assets/images/tarot_major_star_1795960087635.jpg';
import major18Img from '../assets/images/tarot_major_moon_1795960044425.jpg';
import major19Img from '../assets/images/tarot_major_sun_1795960045673.jpg';
import major20Img from '../assets/images/tarot_major_judgement_1795960087873.jpg';
import major21Img from '../assets/images/tarot_major_world_1795960088778.jpg';

import suitWandsImg from '../assets/images/tarot_suit_wands_1795959949866.jpg';
import suitCupsImg from '../assets/images/tarot_suit_cups_1795959950024.jpg';
import suitSwordsImg from '../assets/images/tarot_suit_swords_1795959950801.jpg';
import suitPentaclesImg from '../assets/images/tarot_suit_pentacles_1795959951420.jpg';

export const TAROT_CARD_BACK_IMG = cardBackImg;

export const TAROT_MAJOR_ARTWORK: Record<string, string> = {
  'major-0': major0Img,
  'major-1': major1Img,
  'major-2': major2Img,
  'major-3': major3Img,
  'major-4': major4Img,
  'major-5': major5Img,
  'major-6': major6Img,
  'major-7': major7Img,
  'major-8': major8Img,
  'major-9': major9Img,
  'major-10': major10Img,
  'major-11': major11Img,
  'major-12': major12Img,
  'major-13': major13Img,
  'major-14': major14Img,
  'major-15': major15Img,
  'major-16': major16Img,
  'major-17': major17Img,
  'major-18': major18Img,
  'major-19': major19Img,
  'major-20': major20Img,
  'major-21': major21Img
};

export const TAROT_SUIT_ARTWORK: Record<TarotSuit, string> = {
  major: major17Img,
  wands: suitWandsImg,
  cups: suitCupsImg,
  swords: suitSwordsImg,
  pentacles: suitPentaclesImg
};

export function getTarotCardArtwork(card: TarotCardData): string {
  if (card.arcana === 'major' && TAROT_MAJOR_ARTWORK[card.id]) {
    return TAROT_MAJOR_ARTWORK[card.id];
  }
  return TAROT_SUIT_ARTWORK[card.suit] || major17Img;
}
