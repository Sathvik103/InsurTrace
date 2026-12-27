import datetime
from typing import List, Literal

from pydantic import BaseModel, Field

MAX_RUPEES = 100_000_000

class RepairItem(BaseModel):
    category: Literal["metal", "plastic", "rubber", "nylon", "glass", "fiberglass", "consumables", "labour"]
    cost: float = Field(ge=0, le=MAX_RUPEES)
    # On the IMT 21 list. Set only for goods vehicles, autos and buses, never cars, bikes or taxis.
    imt21_part: bool = False

class PolicyInfo(BaseModel):
    idv: float = Field(ge=0, le=MAX_RUPEES)
    deductible: float = Field(ge=0, le=MAX_RUPEES)
    ncb_percentage: Literal[0, 20, 25, 35, 45, 50]
    zero_depreciation_addon: bool
    imt23_addon: bool = False
    policy_start_date: datetime.date
    rule_version: str = Field(default="MOTOR_INDIA_2026_V1", max_length=50)

class VehicleInfo(BaseModel):
    age_years: float = Field(ge=0, le=100)

class ClaimDecisionInput(BaseModel):
    vehicle: VehicleInfo
    policy: PolicyInfo
    repair_items: List[RepairItem] = Field(max_length=200)
    estimated_base_premium_next_year: float = Field(ge=0, le=MAX_RUPEES)

class SimulationYear(BaseModel):
    year: int
    claim_ncb: int
    self_pay_ncb: int
    claim_premium: float
    self_pay_premium: float
    difference: float # > 0 means self-pay is better

class SensitivityPoint(BaseModel):
    repair_cost: float
    recommendation: str

class ClaimDecisionOutput(BaseModel):
    rule_version: str
    timestamp: str
    
    # Financial breakdown
    total_estimate: float
    admissible_amount: float
    depreciation_deduction: float
    deductible_deduction: float
    # IMT 21 parts: the whole cost without IMT 23, or the owner's half with it.
    not_covered_deduction: float = 0.0
    # The part of estimated_payout that comes from IMT 23.
    imt23_payment: float = 0.0
    estimated_payout: float
    
    immediate_out_of_pocket: float
    future_ncb_impact: float
    effective_claim_cost: float
    self_pay_cost: float
    
    estimated_saving: float
    recommendation: str # "CLAIM", "SELF-PAY", "BORDERLINE"
    
    break_even_threshold: float
    
    # Explanations
    explanations: List[str]
    
    # Simulations
    simulation_3_year: List[SimulationYear]
    sensitivity_analysis: List[SensitivityPoint]
