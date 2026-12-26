const env = import.meta.env;
export const enabled =
  env.VITE_AD_ENABLED === "true" &&
  !!env.VITE_UNI_AD_ADPID &&
  !env.VITE_UNI_AD_ADPID.startsWith("YOUR_");

export function play(ticketId: string, loaded: () => void): Promise<boolean> {
  return new Promise((resolve, reject) => {
    if (!enabled || !uni.createRewardedVideoAd) throw Error("广告暂未开放");
    // TODO 微信渠道真机核对 urlCallback.userId 是否原样映射为 user_id。
    const unit = env.VITE_WECHAT_AD_UNIT_ID;
    const options = {
      adpid: env.VITE_UNI_AD_ADPID,
      adUnitId: unit && !unit.startsWith("YOUR_") ? unit : undefined,
      urlCallback: { userId: ticketId },
    };
    const ad = uni.createRewardedVideoAd(options);
    let finished = false;
    function finish(ended?: boolean) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (ended === undefined) reject(Error("暂无可用广告，请稍后再试"));
      else resolve(ended);
      ad.destroy?.();
    }
    const timer = setTimeout(() => finish(), 20000);
    ad.onLoad(loaded);
    ad.onError(() => finish());
    ad.onClose((result) => finish(result?.isEnded === true));
    ad.load()
      .then(async () => {
        if (finished) return;
        await ad.show();
        clearTimeout(timer);
      })
      .catch(() => finish());
  });
}
