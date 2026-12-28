import logging

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import JSONResponse

from dependencies import require_role
from services.parcel_network import NetworkUnavailable, NotYet, Size, get_parcel_network
from services.rate_limit import limiter, sensitive_limit

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/fleet", tags=["Fleet"])


@router.get("/affected-parcels", dependencies=[Depends(require_role(["FLEET_OPERATOR", "ADMIN"]))])
@limiter.limit(sensitive_limit)
async def affected_parcels(
    request: Request,
    size: Size,
    days: int = Query(ge=1, le=365),
    slot: int = Query(default=0, ge=0, le=999, description="Gives different vehicles different sample trucks"),
):
    """Parcels that lose their ride while a sample truck is off the road. 202 until the answer is in."""
    network = get_parcel_network()
    if network is None:
        raise HTTPException(status_code=503, detail="The sample parcel network is not connected.")
    try:
        return {"status": "ready", **await network.affected(size, days, slot)}
    except NotYet:
        return JSONResponse(status_code=202, content={"status": "waiting"})
    except NetworkUnavailable as e:
        logger.warning("Parcel network unavailable: %s", e)
        raise HTTPException(status_code=503, detail="The sample parcel network can't answer right now. Try again in a few minutes.")
