import { Router, type IRouter } from "express";
import healthRouter from "./health";
import dashboardAuthRouter from "./dashboard/auth";
import dashboardGuildsRouter from "./dashboard/guilds";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/dashboard", dashboardAuthRouter);
router.use("/dashboard", dashboardGuildsRouter);

export default router;
