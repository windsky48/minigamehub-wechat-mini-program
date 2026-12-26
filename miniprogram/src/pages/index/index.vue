<template>
  <view class="wrap">
    <view class="card hero">
      <view class="row"
        ><text>平台积分</text
        ><text class="tag">{{ info.bound ? "已绑定" : "未绑定" }}</text></view
      >
      <view class="balance">{{ info.bound ? info.points : "—" }}</view>
      <view>{{
        info.bound ? info.displayName : "绑定 MiniGameHub 账号后即可领取积分"
      }}</view>
    </view>
    <view class="card">
      <view class="row"
        ><text class="title">激励视频</text
        ><text v-if="info.reward" class="amount"
          >+{{ info.reward }} 积分</text
        ></view
      >
      <view v-if="info.bound" class="note"
        >今日剩余 {{ info.remaining }} / {{ info.limit }} 次 ·
        北京时间零点重置</view
      >
      <button v-if="!accepted" @tap="privacy = true">阅读隐私政策</button>
      <button v-else-if="!ready" :disabled="loading" @tap="refresh">
        {{ loading ? "登录中…" : "重新登录" }}
      </button>
      <button v-else-if="!info.bound" @tap="go('bind')">绑定网站账号</button>
      <button
        v-else
        :disabled="!!phase || !info.remaining || !enabled"
        @tap="watch"
      >
        {{
          phase ||
          (!info.remaining
            ? "今日次数已用完"
            : enabled
              ? "看广告得积分"
              : "广告暂未开放")
        }}
      </button>
      <view class="note">{{
        message || "自愿完整观看后可获得网站虚拟积分，积分不可提现。"
      }}</view>
    </view>
    <view class="card">
      <view v-if="info.bound" class="row link" @tap="go('history')"
        >积分记录 <text>›</text></view
      >
      <view class="row link" @tap="go('privacy')">隐私政策 <text>›</text></view>
    </view>
    <view v-if="privacy" class="shade">
      <view class="card">
        <view class="title">隐私保护提示</view>
        <view class="note"
          >经你同意后，我们将使用微信登录标识、网站账号及广告交易记录，用于账号绑定、核对观看结果和发放积分。观看广告时会向广告服务商传递一次性标识。</view
        >
        <view class="link" @tap="go('privacy')">阅读完整隐私政策 ›</view>
        <button @tap="agree">同意并登录</button>
        <view class="link" style="text-align: center" @tap="privacy = false"
          >暂不同意</view
        >
      </view>
    </view>
  </view>
</template>
<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { request, consent, notice } from "../../services/request";
import { enabled, play } from "../../services/rewarded-ad";
const accepted = ref(consent());
const privacy = ref(!accepted.value);
const ready = ref(false);
const loading = ref(false);
const info = ref<any>({});
const phase = ref("");
const message = ref("");
function go(page: string) {
  uni.navigateTo({ url: "/pages/" + page + "/index" });
}
function agree() {
  uni.setStorageSync("privacy-v1", true);
  accepted.value = true;
  privacy.value = false;
  refresh();
}
async function refresh() {
  if (!accepted.value || loading.value) return;
  loading.value = true;
  try {
    info.value = await request("me");
    ready.value = true;
  } catch (error) {
    ready.value = false;
    notice(error);
  } finally {
    loading.value = false;
  }
}
onShow(() => {
  if (!phase.value) refresh();
});
async function watch() {
  if (phase.value || !info.value.bound || !enabled || !info.value.remaining)
    return;
  phase.value = "广告加载中…";
  message.value = "";
  try {
    const { ticketId } = await request("reward/prepare", {});
    const ended = await play(ticketId, () => {
      phase.value = "广告已加载";
    });
    if (!ended) {
      message.value = "未完整观看，本次未获得积分";
      return;
    }
    phase.value = "奖励发放中";
    message.value = "奖励确认中，请稍后查看积分记录";
    for (let i = 0; i < 6; i++) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      if ((await request("reward/status?ticketId=" + ticketId)).credited) {
        message.value = "积分已到账";
        break;
      }
    }
  } catch (error) {
    notice(error);
  } finally {
    await refresh();
    phase.value = "";
  }
}
</script>
<style>
.hero {
  background: linear-gradient(135deg, #083e35, #09755b);
  color: white;
  padding: 44rpx;
}
.balance {
  font-size: 104rpx;
  font-weight: 600;
  margin: 30rpx 0;
  line-height: 1.1;
}
.tag {
  background: #ffffff20;
  padding: 8rpx 20rpx;
  border-radius: 30rpx;
  font-size: 24rpx;
}
.amount {
  color: #087559;
  font-weight: 600;
}
.shade {
  position: fixed;
  inset: 0;
  background: #051a1677;
  display: flex;
  align-items: center;
  padding: 42rpx;
}
</style>
