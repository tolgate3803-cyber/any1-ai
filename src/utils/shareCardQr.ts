/**
 * 공유 카드(이미지) 하단에 넣는 ojust.kr QR 코드.
 *
 * 카톡·문자로 이미지가 재전달될 때도 주소로 돌아올 수 있게, 외부 라이브러리나
 * 네트워크 요청 없이 캔버스에 직접 모듈(점)을 그립니다. QR 행렬은
 * https://ojust.kr (오류정정 M, 버전 2 = 25x25 모듈 + 1모듈 여백) 기준으로
 * 미리 만들어 둔 고정값입니다. 주소가 바뀌면 이 상수도 함께 바꿔 주세요.
 */

export const SHARE_CARD_SITE_URL = 'https://ojust.kr';
export const SHARE_CARD_SITE_LABEL = 'ojust.kr';

const QR_ROWS: string[] = [
  '000000000000000000000000000',
  '011111110111111101011111110',
  '010000010010101110010000010',
  '010111010011100100010111010',
  '010111010110000001010111010',
  '010111010101110000010111010',
  '010000010110000000010000010',
  '011111110101010101011111110',
  '000000000111001001000000000',
  '010001011101101001111110010',
  '011101000000101111000110100',
  '010001010100100010111111000',
  '001001001101110101111101100',
  '011101111001101110111011110',
  '010011001110010011100100100',
  '000110111001111111001111000',
  '000110001100101000001101100',
  '011001011100011011111111000',
  '000000000111001101000100000',
  '011111110111000001010100000',
  '010000010011010111000111100',
  '010111010111101101111111010',
  '010111010001010000111001110',
  '010111010001111101010010100',
  '010000010001101000101111100',
  '011111110101011010100001110',
  '000000000000000000000000000'
];

export const SHARE_CARD_QR_MODULES = QR_ROWS.length;

type RoundedRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => void;

const pathRoundRect: RoundedRect = (ctx, x, y, w, h, r) => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
};

/**
 * 흰 바탕 위에 QR을 그립니다. size 는 QR 전체(바탕 포함) 한 변의 픽셀 크기입니다.
 * 스캔 여유를 위해 모듈 바깥에 조용한 여백(quiet zone)을 2모듈 더 둡니다.
 */
export function drawShareCardQr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  options?: { foreground?: string; background?: string; radius?: number }
): void {
  const foreground = options?.foreground || '#07101F';
  const background = options?.background || '#FFFFFF';
  const radius = options?.radius ?? Math.round(size * 0.12);

  ctx.save();
  pathRoundRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = background;
  ctx.fill();

  const quietModules = 2;
  const totalModules = SHARE_CARD_QR_MODULES + quietModules * 2;
  const moduleSize = size / totalModules;
  const startX = x + moduleSize * quietModules;
  const startY = y + moduleSize * quietModules;

  ctx.fillStyle = foreground;
  for (let row = 0; row < SHARE_CARD_QR_MODULES; row += 1) {
    const line = QR_ROWS[row];
    for (let col = 0; col < SHARE_CARD_QR_MODULES; col += 1) {
      if (line[col] !== '1') continue;
      // 겹침을 없애기 위해 0.5px 씩 넓게 칠합니다(작은 크기에서도 스캔이 잘 되도록).
      ctx.fillRect(
        startX + col * moduleSize,
        startY + row * moduleSize,
        moduleSize + 0.5,
        moduleSize + 0.5
      );
    }
  }
  ctx.restore();
}
