export function readingMinutes(body = '') {
  return Math.max(1, Math.ceil(body.trim().split(/\s+/).length / 200));
}
export function readingLabel(minutes: number) {
  const mod100 = minutes % 100;
  const mod10 = minutes % 10;
  const unit =
    mod100 >= 11 && mod100 <= 14
      ? 'минут'
      : mod10 === 1
        ? 'минута'
        : mod10 >= 2 && mod10 <= 4
          ? 'минуты'
          : 'минут';
  return `${minutes} ${unit}`;
}
