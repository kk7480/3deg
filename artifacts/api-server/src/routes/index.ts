import { Router, type IRouter } from "express";
import healthRouter from "./health";
import tenantRouter from "./tenant";
import dealsRouter from "./deals";
import shocksRouter from "./shocks";
import actionItemsRouter from "./actionItems";
import frictionRouter from "./friction";
import ownersRouter from "./owners";
import threeDegreesRouter from "./threeDegrees";
import trackingRouter from "./tracking";
import authRouter from "./auth";
import cronRouter from "./cron";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(cronRouter);
router.use(tenantRouter);
router.use(dealsRouter);
router.use(shocksRouter);
router.use(actionItemsRouter);
router.use(frictionRouter);
router.use(ownersRouter);
router.use(trackingRouter);
router.use(threeDegreesRouter);

export default router;
