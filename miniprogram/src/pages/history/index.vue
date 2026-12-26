<template>
  <view class="wrap">
    <view v-if="!rows.length" class="card">{{ status }}</view>
    <view v-for="row in rows" :key="row.trans_id" class="card">
      <view class="row"
        ><text>激励视频奖励</text
        ><text style="color: #087559">+{{ row.points }} 积分</text></view
      >
      <view class="note"
        >{{ format(row.time) }} ·
        {{ row.status === "credited" ? "已到账" : "确认中" }}</view
      >
      <view class="note"
        >交易号 {{ row.trans_id.slice(0, 4) }}…{{
          row.trans_id.slice(-4)
        }}</view
      >
    </view>
  </view>
</template>
<script setup lang="ts">
import { ref } from "vue";
import { onShow } from "@dcloudio/uni-app";
import { request, notice } from "../../services/request";
const rows = ref<any[]>([]);
const status = ref("加载中…");
const format = (time: number) =>
  new Date(time + 28800000).toISOString().slice(0, 19).replace("T", " ") +
  " 北京时间";
onShow(async () => {
  try {
    rows.value = await request("history");
    status.value = "暂无奖励记录";
  } catch (error) {
    status.value = "加载失败，请返回重试";
    notice(error);
  }
});
</script>
