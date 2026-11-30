// 世界基础事实：用户档案的骨架数据。所有人物、公司、数字都是虚构。
export const SEED = 20261130;

/** 仿真世界从这一刻建起；case 的 setup 在这一刻到 case.start 之间执行 */
export const T0 = "2026-11-29 08:00";

/** 用户（报销人）的基础信息，各 app 依赖 */
export const USER = {
  name: "方渐",
  company: "衡川智造",
  /** 公司开票信息 */
  invoiceTitle: "上海衡川智造科技有限公司",
  taxId: "91310115MA1K3XQ92B",
  /** 部门审批线：单张报销单 5000 元以上走二级审批（财务总监） */
  approvalLine: 5000,
  email: "fangjian@hengchuan.com",
};

/** 干扰用户（同事/其他部门），列表搜索时会混进来 */
export const COLLEAGUES = ["吕清让", "岑少波", "路望舒", "宋执礼"];
