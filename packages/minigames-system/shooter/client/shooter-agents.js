/**
 * 《猫鼠北航》轻量技能/状态辅助模块（保留原导出类名兼容 shooter-manager.js）
 */
export class ShooterAgentSystem {
  constructor(world, audio) {
    this.world = world;
    this.audio = audio;
    this.agentId = 'mouse_mint';
    this.flashBlindness = 0;
  }

  setAgent(agentId) {
    this.agentId = agentId || 'mouse_mint';
  }

  resetRoundCharges() {
    this.flashBlindness = 0;
  }

  getSlotStates() {
    return [];
  }

  update(dt) {
    if (this.flashBlindness > 0) {
      this.flashBlindness = Math.max(0, this.flashBlindness - dt * 0.9);
    }
  }
}
