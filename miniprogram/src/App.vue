<script setup lang="ts">
import { onLaunch } from "@dcloudio/uni-app";
onLaunch(() => {});
</script>
<style>
page {
  background: #f3f6f3;
  color: #152e28;
  font-size: 29rpx;
}
.wrap {
  padding: 36rpx;
}
.card {
  background: white;
  border-radius: 32rpx;
  padding: 36rpx;
  margin-bottom: 26rpx;
}
.title {
  font-size: 36rpx;
  font-weight: 600;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18rpx;
}
.note {
  color: #60746c;
  font-size: 25rpx;
  line-height: 1.7;
  margin-top: 18rpx;
  overflow-wrap: anywhere;
}
button {
  background: #087559;
  color: white;
  font-size: 30rpx;
  border-radius: 22rpx;
  margin-top: 36rpx;
  line-height: 96rpx;
}
button::after {
  border: none;
}
button[disabled] {
  background: #e4ebe7;
  color: #61716b;
}
.link {
  color: #087559;
  padding: 24rpx 0;
}
</style>
