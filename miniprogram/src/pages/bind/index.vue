<template>
  <view class="wrap"
    ><view class="card">
      <view class="title">输入网站绑定码</view>
      <view class="note"
        >登录 {{ website }}，在个人中心生成 8
        位绑定码。绑定后无法自行换绑，请确认当前账号。</view
      >
      <input v-model="code" maxlength="9" placeholder="8 位绑定码" />
      <button :disabled="busy || normalized.length !== 8" @tap="bind">
        确认绑定
      </button>
    </view></view
  >
</template>
<script setup lang="ts">
import { ref, computed } from "vue";
import { request, website, notice } from "../../services/request";
const code = ref("");
const normalized = computed(() => code.value.replace(/\s/g, "").toUpperCase());
const busy = ref(false);
async function bind() {
  if (busy.value) return;
  busy.value = true;
  try {
    await request("bind", { bindCode: normalized.value });
    uni.navigateBack();
  } catch (error) {
    notice(error);
  } finally {
    busy.value = false;
  }
}
</script>
<style>
input {
  background: #f3f6f3;
  padding: 30rpx;
  letter-spacing: 6rpx;
  margin-top: 36rpx;
  border-radius: 18rpx;
}
</style>
